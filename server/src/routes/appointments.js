import { Router } from 'express';
import { query, getClient } from '../config/db.js';
import { authRequired, requireRole, getProfileId } from '../middleware/auth.js';
import { genCode } from '../utils/ids.js';
import { notify } from '../services/notify.js';
import { queueStatus, predictWaitForAppointment, refreshEstimates } from '../services/waitingTime.js';

const router = Router();
router.use(authRequired);

// Book appointment — transaction prevents double booking via UNIQUE constraint
router.post('/', requireRole('patient','admin'), async (req, res) => {
  const { doctor_id, appointment_date, start_time, type = 'in_person', reason,
          wheelchair_request = false, wheelchair_booking_id = null, patient_id: adminPatientId } = req.body || {};
  // Only patients have a patients-profile id; admins may book on behalf via patient_id
  let patientId;
  if (req.user.role === 'admin') {
    if (!adminPatientId) return res.status(400).json({ error: 'patient_id is required when booking as admin' });
    const check = await query('SELECT id FROM patients WHERE id=$1', [adminPatientId]);
    if (!check.rows[0]) return res.status(404).json({ error: 'Patient not found' });
    patientId = adminPatientId;
  } else {
    patientId = await getProfileId(req, res);
    if (!patientId) return res.status(404).json({ error: 'Patient profile not found' });
  }
  if (!doctor_id || !appointment_date || !start_time) {
    return res.status(400).json({ error: 'doctor_id, appointment_date and start_time are required' });
  }
  const durMin = type === 'video' ? 20 : 30;
  const [h, m] = start_time.split(':').map(Number);
  const endMin = h * 60 + m + durMin;
  const end_time = `${String(Math.floor(endMin/60)).padStart(2,'0')}:${String(endMin%60).padStart(2,'0')}`;

  const client = await getClient();
  try {
    await client.query('BEGIN');
    // verify doctor exists and slot is within availability
    const doc = await client.query('SELECT * FROM doctors WHERE id=$1', [doctor_id]);
    if (!doc.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Doctor not found' }); }

    // pre-check slot conflict (unique index is the final guard)
    const existing = await client.query(
      `SELECT id FROM appointments WHERE doctor_id=$1 AND appointment_date=$2 AND start_time=$3 AND status != 'cancelled'`,
      [doctor_id, appointment_date, start_time]);
    if (existing.rows.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This time slot is already booked. Please choose another slot.' });
    }

    let appt;
    try {
      await client.query('SAVEPOINT ins_appt');
      const ins = await client.query(
        `INSERT INTO appointments (patient_id, doctor_id, appointment_date, start_time, end_time, type, reason, wheelchair_request, wheelchair_booking_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [patientId, doctor_id, appointment_date, start_time, end_time, type, reason || null, wheelchair_request, wheelchair_booking_id]
      );
      appt = ins.rows[0];
    } catch (e) {
      await client.query('ROLLBACK TO SAVEPOINT ins_appt');
      if (e.code === '23505') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'This time slot is already booked. Please choose another slot.' });
      }
      throw e;
    }

    // create queue entry for in-person appointments on the day
    if (type === 'in_person' && appointment_date === new Date().toISOString().slice(0, 10)) {
      const { rows: pos } = await client.query(
        `SELECT COALESCE(MAX(position),0)+1 AS next FROM waiting_queue q JOIN appointments a ON a.id=q.appointment_id
         WHERE q.doctor_id=$1 AND a.appointment_date=$2`, [doctor_id, appointment_date]);
      await client.query(
        `INSERT INTO waiting_queue (appointment_id, doctor_id, patient_id, position) VALUES ($1,$2,$3,$4)`,
        [appt.id, doctor_id, patientId, pos[0].next]);
    }

    // video consultation room
    if (type === 'video') {
      const roomId = genCode('ROOM', 10);
      await client.query(
        `INSERT INTO video_consultations (appointment_id, patient_id, doctor_id, room_id, scheduled_at)
         VALUES ($1,$2,$3,$4, ($5::date + $6::time))`,
        [appt.id, patientId, doctor_id, roomId, appointment_date, start_time]);
      await client.query('UPDATE appointments SET video_consultation_id=(SELECT id FROM video_consultations WHERE room_id=$1) WHERE id=$2', [roomId, appt.id]);
    }

    await client.query('COMMIT');

    const docName = (await query('SELECT u.full_name FROM doctors d JOIN users u ON u.id=d.user_id WHERE d.id=$1', [doctor_id])).rows[0]?.full_name;
    const patientUser = (await query('SELECT user_id FROM patients WHERE id=$1', [patientId])).rows[0].user_id;
    await notify(patientUser, 'Appointment Confirmed', `Appointment ${appt.id.slice(0,8).toUpperCase()} with Dr. ${docName} on ${appointment_date} at ${start_time} is confirmed.`, 'appointment', 'appointment', appt.id);
    const docUser = (await query('SELECT user_id FROM doctors WHERE id=$1', [doctor_id])).rows[0].user_id;
    await notify(docUser, 'New Appointment', `${appt.appointment_date} ${start_time} - ${type} appointment booked.`, 'appointment', 'appointment', appt.id);

    res.status(201).json(appt);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally { client.release(); }
});

// List appointments for current user
router.get('/', async (req, res) => {
  const role = req.user.role;
  const { status, date } = req.query;
  let sql, params = [];
  if (role === 'patient') {
    const pid = await getProfileId(req, res);
    sql = `SELECT a.*, u.full_name AS doctor_name, d.specialization, d.consultation_fee
           FROM appointments a JOIN doctors d ON d.id=a.doctor_id JOIN users u ON u.id=d.user_id
           WHERE a.patient_id=$1`;
    params = [pid];
  } else if (role === 'doctor') {
    const did = await getProfileId(req, res);
    sql = `SELECT a.*, u.full_name AS patient_name, u.phone AS patient_phone
           FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN users u ON u.id=p.user_id
           WHERE a.doctor_id=$1`;
    params = [did];
  } else if (role === 'admin') {
    sql = `SELECT a.*, u.full_name AS patient_name, d2.full_name AS doctor_name, d.specialization
           FROM appointments a
           JOIN patients p ON p.id=a.patient_id JOIN users u ON u.id=p.user_id
           JOIN doctors d ON d.id=a.doctor_id JOIN users d2 ON d2.id=d.user_id`;
  } else {
    return res.status(403).json({ error: 'Not permitted' });
  }
  const conds = [];
  if (status) { params.push(status); conds.push(`a.status=$${params.length}`); }
  if (date) { params.push(date); conds.push(`a.appointment_date=$${params.length}`); }
  if (conds.length) sql += ' AND ' + conds.join(' AND ');
  sql += role === 'doctor' ? ' ORDER BY a.appointment_date DESC, a.start_time' : ' ORDER BY a.appointment_date, a.start_time';
  const { rows } = await query(sql, params);
  res.json(rows);
});

// Patient: cancel or reschedule
router.put('/:id', requireRole('patient','doctor','admin'), async (req, res) => {
  const { rows } = await query('SELECT * FROM appointments WHERE id=$1', [req.params.id]);
  const appt = rows[0];
  if (!appt) return res.status(404).json({ error: 'Appointment not found' });

  if (req.user.role === 'patient') {
    const pid = await getProfileId(req, res);
    if (appt.patient_id !== pid) return res.status(403).json({ error: 'Not your appointment' });
  } else if (req.user.role === 'doctor') {
    const did = await getProfileId(req, res);
    if (appt.doctor_id !== did) return res.status(403).json({ error: 'Not your appointment' });
  }

  const { status, appointment_date, start_time } = req.body || {};
  const client = await getClient();
  try {
    await client.query('BEGIN');
    if (status === 'cancelled') {
      await client.query(`UPDATE appointments SET status='cancelled', updated_at=NOW() WHERE id=$1`, [appt.id]);
      await client.query(`UPDATE waiting_queue SET status='cancelled' WHERE appointment_id=$1`, [appt.id]);
    } else if (appointment_date && start_time) {
      const durMin = appt.type === 'video' ? 20 : 30;
      const [h, m] = start_time.split(':').map(Number);
      const endMin = h * 60 + m + durMin;
      const end_time = `${String(Math.floor(endMin/60)).padStart(2,'0')}:${String(endMin%60).padStart(2,'0')}`;
      const upd = await (async () => {
        try {
          await client.query('SAVEPOINT upd_appt');
          return await client.query(
            `UPDATE appointments SET appointment_date=$2, start_time=$3, end_time=$4, updated_at=NOW()
             WHERE id=$1 AND status NOT IN ('completed','cancelled') RETURNING *`,
            [appt.id, appointment_date, start_time, end_time]);
        } catch (e) {
          await client.query('ROLLBACK TO SAVEPOINT upd_appt');
          if (e.code === '23505') return null;
          throw e;
        }
      })();
      if (upd === null) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'New slot conflicts with an existing booking' }); }
      if (!upd.rows.length) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Cannot reschedule this appointment' }); }
    } else if (status && ['confirmed','completed','no_show'].includes(status)) {
      await client.query('UPDATE appointments SET status=$2, updated_at=NOW() WHERE id=$1', [appt.id, status]);
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: e.message });
  } finally { client.release(); }
});

export default router;
