import { Router } from 'express';
import { query, getClient } from '../config/db.js';
import { authRequired, requireRole, getProfileId } from '../middleware/auth.js';
import { genCode } from '../utils/ids.js';
import { notify } from '../services/notify.js';

const router = Router();
router.use(authRequired);

// Patient/doctor lists consultations
router.get('/', async (req, res) => {
  const role = req.user.role;
  if (role === 'patient') {
    const pid = await getProfileId(req, res);
    const { rows } = await query(
      `SELECT vc.*, u.full_name AS doctor_name, d.specialization, a.appointment_date, a.start_time
       FROM video_consultations vc
       JOIN doctors d ON d.id=vc.doctor_id JOIN users u ON u.id=d.user_id
       LEFT JOIN appointments a ON a.id=vc.appointment_id
       WHERE vc.patient_id=$1 ORDER BY vc.scheduled_at DESC`, [pid]);
    res.json(rows);
  } else if (role === 'doctor') {
    const did = await getProfileId(req, res);
    const { rows } = await query(
      `SELECT vc.*, u.full_name AS patient_name FROM video_consultations vc
       JOIN patients p ON p.id=vc.patient_id JOIN users u ON u.id=p.user_id
       WHERE vc.doctor_id=$1 ORDER BY vc.scheduled_at DESC`, [did]);
    res.json(rows);
  } else if (role === 'admin') {
    const { rows } = await query('SELECT * FROM video_consultations ORDER BY scheduled_at DESC LIMIT 200');
    res.json(rows);
  } else {
    res.status(403).json({ error: 'Not permitted' });
  }
});

// Doctor creates standalone video consultation
router.post('/', requireRole('patient','doctor','admin'), async (req, res) => {
  const { doctor_id, scheduled_at, reason } = req.body || {};
  if (!doctor_id || !scheduled_at) return res.status(400).json({ error: 'doctor_id and scheduled_at required' });
  let patientId, doctorId = doctor_id;
  if (req.user.role === 'patient') {
    patientId = await getProfileId(req, res);
  } else if (req.user.role === 'doctor') {
    doctorId = await getProfileId(req, res);
    patientId = req.body.patient_id;
    if (!patientId) return res.status(400).json({ error: 'patient_id required' });
  } else {
    patientId = req.body.patient_id;
  }
  if (!patientId) return res.status(400).json({ error: 'patient_id required' });

  const roomId = genCode('ROOM', 10);
  const { rows } = await query(
    `INSERT INTO video_consultations (patient_id, doctor_id, room_id, scheduled_at)
     VALUES ($1,$2,$3,$4) RETURNING *`, [patientId, doctorId, roomId, scheduled_at]);

  const pu = (await query('SELECT u.id FROM patients p JOIN users u ON u.id=p.user_id WHERE p.id=$1', [patientId])).rows[0];
  const du = (await query('SELECT u.id FROM doctors d JOIN users u ON u.id=d.user_id WHERE d.id=$1', [doctorId])).rows[0];
  if (pu) await notify(pu.id, 'Video Consultation Scheduled', `Your video consultation is scheduled for ${scheduled_at}. Room: ${roomId}`, 'video', 'video_consultation', rows[0].id);
  if (du) await notify(du.id, 'New Video Consultation', `Scheduled at ${scheduled_at}. Room: ${roomId}`, 'video', 'video_consultation', rows[0].id);
  res.status(201).json(rows[0]);
});

// Join/update status (start/end consultation)
router.put('/:id', requireRole('patient','doctor','admin'), async (req, res) => {
  const { status, notes } = req.body || {};
  if (status && !['scheduled','active','completed','cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  if (!status && notes === undefined) return res.status(400).json({ error: 'status or notes required' });
  const { rows: vc } = await query('SELECT * FROM video_consultations WHERE id=$1', [req.params.id]);
  if (!vc[0]) return res.status(404).json({ error: 'Consultation not found' });
  const c = vc[0];
  if (req.user.role === 'patient') {
    const pid = await getProfileId(req, res);
    if (c.patient_id !== pid) return res.status(403).json({ error: 'Not your consultation' });
  } else if (req.user.role === 'doctor') {
    const did = await getProfileId(req, res);
    if (c.doctor_id !== did) return res.status(403).json({ error: 'Not your consultation' });
  }
  const extra = status === 'active' ? ', started_at=COALESCE(started_at,NOW())' :
                status === 'completed' ? ', ended_at=NOW()' : '';
  const sets = [];
  const params = [req.params.id];
  if (status) { params.push(status); sets.push(`status=$${params.length}`); }
  if (notes !== undefined) { params.push(notes); sets.push(`notes=$${params.length}`); }
  if (extra) sets.push(extra.slice(2));
  const { rows } = await query(
    `UPDATE video_consultations SET ${sets.join(', ')} WHERE id=$1 RETURNING *`, params);
  res.json(rows[0]);
});

export default router;
