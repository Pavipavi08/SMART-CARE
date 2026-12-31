import { Router } from 'express';
import { query } from '../config/db.js';
import { authRequired, requireRole, getProfileId } from '../middleware/auth.js';
import { notify } from '../services/notify.js';

const router = Router();
router.use(authRequired);

// Wheelchair fleet: WC-001 .. WC-012 derived deterministically
export const WHEELCHAIRS = Array.from({ length: 12 }, (_, i) => `WC-${String(i + 1).padStart(3, '0')}`);

async function availability() {
  const { rows } = await query(
    `SELECT wheelchair_number, COUNT(*) AS in_use FROM wheelchair_bookings
     WHERE status IN ('assigned','in_use') AND wheelchair_number IS NOT NULL GROUP BY wheelchair_number`);
  const inUse = new Map(rows.map(r => [r.wheelchair_number, Number(r.in_use)]));
  return WHEELCHAIRS.map(n => ({ number: n, available: !inUse.has(n) }));
}

// List fleet availability (patients + staff)
router.get('/availability', async (req, res) => {
  res.json(await availability());
});

// Patient: request wheelchair (optionally linked to appointment)
router.post('/', requireRole('patient','admin'), async (req, res) => {
  const { appointment_id, booking_date, start_time, end_time, mobility_notes } = req.body || {};
  const pid = req.user.role === 'patient' ? await getProfileId(req, res) : null;
  if (req.user.role === 'patient' && !pid) return res.status(404).json({ error: 'Patient profile not found' });
  const patientId = pid || (await query('SELECT id FROM patients ORDER BY created_at LIMIT 1')).rows[0]?.id;
  if (!booking_date) return res.status(400).json({ error: 'booking_date required' });
  const { rows } = await query(
    `INSERT INTO wheelchair_bookings (patient_id, appointment_id, booking_date, start_time, end_time, mobility_notes)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [patientId, appointment_id || null, booking_date, start_time || null, end_time || null, mobility_notes || null]);
  const { rows: admins } = await query(`SELECT id FROM users WHERE role='admin' AND is_active=TRUE`);
  for (const a of admins) {
    await notify(a.id, 'Wheelchair Request', `New wheelchair request for ${booking_date}${mobility_notes ? ': ' + mobility_notes : ''}`, 'wheelchair', 'wheelchair_booking', rows[0].id);
  }
  res.status(201).json(rows[0]);
});

// Patient: my requests
router.get('/mine', requireRole('patient'), async (req, res) => {
  const pid = await getProfileId(req, res);
  const { rows } = await query(
    `SELECT w.*, u.full_name AS assigned_by_name FROM wheelchair_bookings w
     LEFT JOIN users u ON u.id=w.assigned_by WHERE w.patient_id=$1 ORDER BY w.created_at DESC`, [pid]);
  res.json(rows);
});

// Staff/Admin: all bookings with filters
router.get('/', requireRole('admin','doctor','nurse'), async (req, res) => {
  const { status, date } = req.query;
  let sql = `SELECT w.*, u.full_name AS patient_name, u.phone AS patient_phone
             FROM wheelchair_bookings w JOIN patients p ON p.id=w.patient_id JOIN users u ON u.id=p.user_id WHERE 1=1`;
  const params = [];
  if (status) { params.push(status); sql += ` AND w.status=$${params.length}`; }
  if (date) { params.push(date); sql += ` AND w.booking_date=$${params.length}`; }
  sql += ' ORDER BY w.booking_date DESC, w.created_at DESC LIMIT 200';
  const { rows } = await query(sql, params);
  res.json({ bookings: rows, availability: await availability() });
});

// Staff: approve/reject/assign/return
router.put('/:id', requireRole('admin','nurse','doctor'), async (req, res) => {
  const { status, wheelchair_number } = req.body || {};
  const allowed = ['approved','rejected','assigned','in_use','returned','cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ error: `status must be one of ${allowed.join(', ')}` });
  const client = await (await import('../config/db.js')).getClient();
  try {
    await client.query('BEGIN');
    // if assigning, ensure wheelchair is free
    if (status === 'assigned' || status === 'in_use') {
      const num = wheelchair_number;
      if (!num) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'wheelchair_number required' }); }
      const busy = await client.query(
        `SELECT id FROM wheelchair_bookings WHERE wheelchair_number=$1 AND status IN ('assigned','in_use') AND id != $2`,
        [num, req.params.id]);
      if (busy.rows.length) { await client.query('ROLLBACK'); return res.status(409).json({ error: `${num} is already assigned` }); }
    }
    const { rows } = await client.query(
      `UPDATE wheelchair_bookings SET status=$2, wheelchair_number=COALESCE($3, wheelchair_number), assigned_by=$4, updated_at=NOW()
       WHERE id=$1 RETURNING *`,
      [req.params.id, status, wheelchair_number || null, req.user.id]);
    if (!rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Booking not found' }); }
    await client.query('COMMIT');
    // notify patient
    const { rows: pu } = await client.query('SELECT u.id FROM patients p JOIN users u ON u.id=p.user_id WHERE p.id=$1', [rows[0].patient_id]);
    if (pu[0]) {
      await notify(pu[0].id, 'Wheelchair Update', `Your wheelchair request is now '${status}'${wheelchair_number ? ` (${wheelchair_number})` : ''}.`, 'wheelchair', 'wheelchair_booking', rows[0].id);
    }
    res.json(rows[0]);
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally { client.release(); }
});

export default router;
