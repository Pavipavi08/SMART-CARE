import { Router } from 'express';
import { query } from '../config/db.js';
import { authRequired, requireRole, getProfileId } from '../middleware/auth.js';
import { notify } from '../services/notify.js';

const router = Router();

// List nurses — public for booking page
router.get('/nurses', async (req, res) => {
  const { rows } = await query(
    `SELECT n.id AS nurse_id, u.full_name, u.phone, n.specialization, n.experience_years, n.home_visit_enabled
     FROM nurses n JOIN users u ON u.id=n.user_id WHERE u.is_active=TRUE ORDER BY n.experience_years DESC`);
  res.json(rows);
});

router.use(authRequired);

// Patient books nurse service
router.post('/bookings', requireRole('patient'), async (req, res) => {
  const { nurse_id, booking_date, start_time, end_time, service_type = 'injection', booking_type = 'hospital', address, prescription_url } = req.body || {};
  if (!nurse_id || !booking_date || !start_time) return res.status(400).json({ error: 'nurse_id, booking_date, start_time required' });
  const pid = await getProfileId(req, res);
  const durMin = end_time ? null : 30;
  let computedEnd = end_time;
  if (!computedEnd) {
    const [h, m] = start_time.split(':').map(Number);
    const e = h * 60 + m + 30;
    computedEnd = `${String(Math.floor(e/60)).padStart(2,'0')}:${String(e%60).padStart(2,'0')}`;
  }
  const { rows } = await query(
    `INSERT INTO nurse_bookings (patient_id, nurse_id, booking_date, start_time, end_time, service_type, booking_type, address, prescription_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [pid, nurse_id, booking_date, start_time, computedEnd, service_type, booking_type, address || null, prescription_url || null]);
  const nu = (await query('SELECT u.id FROM nurses n JOIN users u ON u.id=n.user_id WHERE n.id=$1', [nurse_id])).rows[0];
  if (nu) await notify(nu.id, 'New Nurse Booking', `${service_type} on ${booking_date} at ${start_time} (${booking_type}).`, 'nurse_booking', 'nurse_booking', rows[0].id);
  res.status(201).json(rows[0]);
});

router.get('/bookings', async (req, res) => {
  const role = req.user.role;
  let sql = `SELECT nb.*, u.full_name AS patient_name, u2.full_name AS nurse_name, u.phone AS patient_phone
             FROM nurse_bookings nb
             JOIN patients p ON p.id=nb.patient_id JOIN users u ON u.id=p.user_id
             JOIN nurses n ON n.id=nb.nurse_id JOIN users u2 ON u2.id=n.user_id`;
  const params = [];
  if (role === 'patient') { const pid = await getProfileId(req, res); sql += ' WHERE nb.patient_id=$1'; params.push(pid); }
  else if (role === 'nurse') { const nid = await getProfileId(req, res); sql += ' WHERE nb.nurse_id=$1'; params.push(nid); }
  else if (role === 'admin') { /* all */ }
  else return res.status(403).json({ error: 'Not permitted' });
  sql += ' ORDER BY nb.booking_date DESC, nb.start_time DESC LIMIT 200';
  res.json((await query(sql, params)).rows);
});

router.put('/bookings/:id', requireRole('nurse','admin','patient'), async (req, res) => {
  const { status, nurse_notes } = req.body || {};
  const allowed = ['pending','accepted','rejected','completed','cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const { rows: b } = await query('SELECT * FROM nurse_bookings WHERE id=$1', [req.params.id]);
  if (!b[0]) return res.status(404).json({ error: 'Booking not found' });
  const booking = b[0];
  if (req.user.role === 'patient') {
    const pid = await getProfileId(req, res);
    if (booking.patient_id !== pid || status !== 'cancelled') return res.status(403).json({ error: 'Patients can only cancel' });
  } else if (req.user.role === 'nurse') {
    const nid = await getProfileId(req, res);
    if (booking.nurse_id !== nid) return res.status(403).json({ error: 'Not your booking' });
  }
  const { rows } = await query(
    'UPDATE nurse_bookings SET status=$2, nurse_notes=COALESCE($3,nurse_notes), updated_at=NOW() WHERE id=$1 RETURNING *',
    [req.params.id, status, nurse_notes || null]);
  const pu = (await query('SELECT u.id FROM patients p JOIN users u ON u.id=p.user_id WHERE p.id=$1', [booking.patient_id])).rows[0];
  if (pu) await notify(pu.id, 'Nurse Booking Update', `Your nurse booking is now '${status}'.`, 'nurse_booking', 'nurse_booking', booking.id);
  res.json(rows[0]);
});

export default router;
