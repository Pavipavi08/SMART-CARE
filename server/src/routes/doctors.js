import { Router } from 'express';
import { query } from '../config/db.js';
import { authRequired, requireRole } from '../middleware/auth.js';

const router = Router();

// Public doctor directory
router.get('/', async (req, res) => {
  const { specialization, department } = req.query;
  let sql = `SELECT d.id AS doctor_id, u.full_name, u.phone, d.specialization, d.experience_years,
                    d.consultation_fee, d.department, d.bio, d.video_consult_enabled
             FROM doctors d JOIN users u ON u.id = d.user_id WHERE u.is_active = TRUE`;
  const params = [];
  if (specialization) { params.push(`%${specialization}%`); sql += ` AND d.specialization ILIKE $${params.length}`; }
  if (department) { params.push(`%${department}%`); sql += ` AND d.department ILIKE $${params.length}`; }
  sql += ' ORDER BY d.experience_years DESC';
  const { rows } = await query(sql, params);
  res.json(rows);
});

router.get('/:id', async (req, res) => {
  const { rows } = await query(
    `SELECT d.*, u.full_name, u.phone FROM doctors d JOIN users u ON u.id=d.user_id WHERE d.id=$1`,
    [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Doctor not found' });
  res.json(rows[0]);
});

// Doctor's own availability
router.get('/:id/availability', async (req, res) => {
  const { rows } = await query(
    'SELECT * FROM doctor_availability WHERE doctor_id=$1 AND is_active=TRUE ORDER BY day_of_week, start_time',
    [req.params.id]);
  res.json(rows);
});

// Doctor updates own availability (full replace)
router.put('/:id/availability', authRequired, requireRole('doctor','admin'), async (req, res) => {
  const { rows } = await query('SELECT id FROM doctors WHERE id=$1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Doctor not found' });
  const doctorUser = (await query('SELECT user_id FROM doctors WHERE id=$1', [req.params.id])).rows[0].user_id;
  if (req.user.role === 'doctor' && doctorUser !== req.user.id) {
    return res.status(403).json({ error: 'Can only update own availability' });
  }
  const { slots } = req.body || {};
  if (!Array.isArray(slots)) return res.status(400).json({ error: 'slots array required: [{day_of_week,start_time,end_time,slot_duration_min}]' });
  const client = await (await import('../config/db.js')).getClient();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE doctor_availability SET is_active=FALSE WHERE doctor_id=$1', [req.params.id]);
    for (const s of slots) {
      await client.query(
        `INSERT INTO doctor_availability (doctor_id, day_of_week, start_time, end_time, slot_duration_min, is_active)
         VALUES ($1,$2,$3,$4,$5,TRUE)`,
        [req.params.id, s.day_of_week, s.start_time, s.end_time, s.slot_duration_min || 30]);
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: e.message });
  } finally { client.release(); }
});

// Available slots for a doctor on a date (excludes booked slots)
router.get('/:id/slots', async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date query param required (YYYY-MM-DD)' });
  const day = new Date(date + 'T00:00:00').getDay();
  const { rows: avail } = await query(
    `SELECT * FROM doctor_availability WHERE doctor_id=$1 AND day_of_week=$2 AND is_active=TRUE`,
    [req.params.id, day]);
  if (!avail.length) return res.json({ slots: [], message: 'Doctor not available on this day' });

  const { rows: booked } = await query(
    `SELECT start_time, end_time FROM appointments
     WHERE doctor_id=$1 AND appointment_date=$2 AND status NOT IN ('cancelled')`,
    [req.params.id, date]);

  const bookedSet = new Set(booked.map(b => String(b.start_time).slice(0, 5)));
  const slots = [];
  for (const a of avail) {
    let [h, m] = a.start_time.split(':').map(Number);
    const [eh, em] = a.end_time.split(':').map(Number);
    const dur = a.slot_duration_min || 30;
    while (h * 60 + m + dur <= eh * 60 + em) {
      const t = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
      const endMin = h * 60 + m + dur;
      const end = `${String(Math.floor(endMin/60)).padStart(2,'0')}:${String(endMin%60).padStart(2,'0')}`;
      if (!bookedSet.has(t)) slots.push({ start: t, end });
      m += dur; if (m >= 60) { h += Math.floor(m/60); m %= 60; }
    }
  }
  res.json({ slots, date, day_of_week: day });
});

export default router;
