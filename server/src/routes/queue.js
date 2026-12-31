import { Router } from 'express';
import { query, getClient } from '../config/db.js';
import { authRequired, requireRole, getProfileId } from '../middleware/auth.js';
import { queueStatus, predictWaitForAppointment, refreshEstimates } from '../services/waitingTime.js';

const router = Router();
router.use(authRequired);

// Patient: my queue position + estimated wait today
router.get('/mine', async (req, res) => {
  const pid = await getProfileId(req, res);
  const { rows } = await query(
    `SELECT q.*, a.appointment_date, u.full_name AS doctor_name
     FROM waiting_queue q
     JOIN appointments a ON a.id = q.appointment_id
     JOIN doctors d ON d.id = q.doctor_id JOIN users u ON u.id = d.user_id
     WHERE q.patient_id=$1 AND a.appointment_date = CURRENT_DATE
       AND q.status IN ('waiting','called','in_consultation')
     ORDER BY q.checked_in_at DESC LIMIT 1`, [pid]);
  if (!rows[0]) return res.json({ in_queue: false });
  const pred = await predictWaitForAppointment(rows[0].appointment_id);
  res.json({ in_queue: true, ...rows[0], prediction: pred });
});

// Doctor/Admin: live queue for a doctor on a date
router.get('/doctor/:doctorId', requireRole('doctor','admin','patient'), async (req, res) => {
  const { date } = req.query;
  const d = date || new Date().toISOString().slice(0, 10);
  if (req.user.role === 'doctor') {
    const did = await getProfileId(req, res);
    if (did !== req.params.doctorId) return res.status(403).json({ error: 'Not your queue' });
  }
  await refreshEstimates(req.params.doctorId, d);
  const status = await queueStatus(req.params.doctorId, d);
  res.json(status);
});

// Patient check-in: creates queue entry if appointment is today
router.post('/checkin/:appointmentId', requireRole('patient'), async (req, res) => {
  const pid = await getProfileId(req, res);
  const { rows } = await query('SELECT * FROM appointments WHERE id=$1 AND patient_id=$2', [req.params.appointmentId, pid]);
  const appt = rows[0];
  if (!appt) return res.status(404).json({ error: 'Appointment not found' });
  if (appt.appointment_date !== new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ error: 'Check-in is only available on the appointment date' });
  }
  const existing = await query('SELECT id FROM waiting_queue WHERE appointment_id=$1', [appt.id]);
  if (existing.rows.length) return res.json({ ok: true, already: true });
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const { rows: pos } = await client.query(
      `SELECT COALESCE(MAX(position),0)+1 AS next FROM waiting_queue q JOIN appointments a ON a.id=q.appointment_id
       WHERE q.doctor_id=$1 AND a.appointment_date=$2 AND q.status IN ('waiting','called','in_consultation')`,
      [appt.doctor_id, appt.appointment_date]);
    await client.query(
      `INSERT INTO waiting_queue (appointment_id, doctor_id, patient_id, position) VALUES ($1,$2,$3,$4)`,
      [appt.id, appt.doctor_id, pid, pos[0].next]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally { client.release(); }
});

// Doctor: call next patient / start consultation / complete
router.post('/:queueId/:action', requireRole('doctor','admin'), async (req, res) => {
  const { action } = req.params;
  const { rows } = await query('SELECT * FROM waiting_queue WHERE id=$1', [req.params.queueId]);
  const q = rows[0];
  if (!q) return res.status(404).json({ error: 'Queue entry not found' });
  if (req.user.role === 'doctor') {
    const did = await getProfileId(req, res);
    if (q.doctor_id !== did) return res.status(403).json({ error: 'Not your queue' });
  }
  const valid = { call: ['waiting'], start: ['waiting','called'], complete: ['in_consultation','called','waiting'] };
  if (!valid[action]) return res.status(400).json({ error: 'Invalid action' });
  if (!valid[action].includes(q.status)) {
    return res.status(400).json({ error: `Cannot ${action} a patient in status '${q.status}'` });
  }
  let sql;
  if (action === 'call') sql = `UPDATE waiting_queue SET status='called', called_at=NOW() WHERE id=$1`;
  else if (action === 'start') sql = `UPDATE waiting_queue SET status='in_consultation' WHERE id=$1`;
  else sql = `UPDATE waiting_queue SET status='completed', completed_at=NOW() WHERE id=$1`;
  await query(sql, [q.id]);
  // mark appointment completed when consultation completes
  if (action === 'complete') {
    await query(`UPDATE appointments SET status='completed', updated_at=NOW() WHERE id=$1`, [q.appointment_id]);
  }
  // notify patient on call
  if (action === 'call') {
    const { rows: pu } = await query('SELECT u.id FROM patients p JOIN users u ON u.id=p.user_id WHERE p.id=$1', [q.patient_id]);
    if (pu[0]) {
      const { notify } = await import('../services/notify.js');
      await notify(pu[0].id, 'Your Turn is Near', 'Please proceed to the consultation room. Your estimated wait has been updated.', 'queue');
    }
  }
  res.json({ ok: true });
});

export default router;
