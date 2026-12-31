import { Router } from 'express';
import { query } from '../config/db.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import { genCode } from '../utils/ids.js';
import { notify, notifyRole } from '../services/notify.js';

const router = Router();
router.use(authRequired);

const EMERGENCY_CONTACTS = [
  { service: 'Ambulance', number: '108' },
  { service: 'Police', number: '100' },
  { service: 'Fire', number: '101' },
  { service: 'Women Helpline', number: '181' },
];

// Anyone (authenticated) can report an accident/emergency — public form on site also uses token-less? Keep authRequired but provide a public variant below.
router.post('/', async (req, res) => {
  const { location, incident_date, incident_time, description, patient_name, patient_phone, injuries, image_url } = req.body || {};
  if (!location || !incident_date || !incident_time) {
    return res.status(400).json({ error: 'location, incident_date and incident_time are required' });
  }
  const reportId = genCode('ACC', 10);
  const { rows } = await query(
    `INSERT INTO accident_reports (report_id, reported_by, location, incident_date, incident_time, description, patient_name, patient_phone, injuries, image_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [reportId, req.user?.id || null, location, incident_date, incident_time, description || null,
     patient_name || null, patient_phone || null, injuries || null, image_url || null]);
  await notifyRole('admin', 'New Accident Report', `Report ${reportId} at ${location} on ${incident_date} ${incident_time}.`, 'accident');
  res.status(201).json({ ...rows[0], disclaimer: 'This report does not dispatch an ambulance or guarantee emergency assistance. Call 108 for immediate help.' });
});

// Public (unauthenticated) report — used by the Emergency button for anyone
export const publicRouter = Router();
publicRouter.post('/', async (req, res) => {
  try {
    const { location, incident_date, incident_time, description, patient_name, patient_phone, injuries } = req.body || {};
    if (!location || !incident_date || !incident_time) {
      return res.status(400).json({ error: 'location, incident_date and incident_time are required' });
    }
    const reportId = genCode('ACC', 10);
    const { rows } = await query(
      `INSERT INTO accident_reports (report_id, location, incident_date, incident_time, description, patient_name, patient_phone, injuries)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [reportId, location, incident_date, incident_time, description || null, patient_name || null, patient_phone || null, injuries || null]);
    await notifyRole('admin', 'New Accident Report', `Report ${reportId} at ${location}.`, 'accident');
    res.status(201).json({ ...rows[0], disclaimer: 'This report does not dispatch an ambulance or guarantee emergency assistance. Call 108 for immediate help.' });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
publicRouter.get('/contacts', (req, res) => res.json(EMERGENCY_CONTACTS));

// My reports (any role)
router.get('/mine', async (req, res) => {
  const { rows } = await query('SELECT * FROM accident_reports WHERE reported_by=$1 ORDER BY created_at DESC', [req.user.id]);
  res.json(rows);
});

// Staff: all reports
router.get('/', requireRole('admin','doctor','nurse'), async (req, res) => {
  const { status } = req.query;
  let sql = 'SELECT * FROM accident_reports';
  const params = [];
  if (status) { params.push(status); sql += ' WHERE status=$1'; }
  sql += ' ORDER BY created_at DESC LIMIT 200';
  res.json((await query(sql, params)).rows);
});

// Staff: update status / assign
router.put('/:id', requireRole('admin','doctor','nurse'), async (req, res) => {
  const { status, assigned_staff } = req.body || {};
  const allowed = ['reported','acknowledged','in_progress','resolved','closed'];
  if (status && !allowed.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const { rows } = await query(
    `UPDATE accident_reports SET status=COALESCE($2,status), assigned_staff=COALESCE($3,assigned_staff), updated_at=NOW()
     WHERE id=$1 RETURNING *`,
    [req.params.id, status || null, assigned_staff || req.user.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Report not found' });
  if (rows[0].reported_by) {
    await notify(rows[0].reported_by, 'Accident Report Update', `Report ${rows[0].report_id} status: ${rows[0].status}`, 'accident', 'accident_report', rows[0].id);
  }
  res.json(rows[0]);
});

router.get('/contacts', (req, res) => res.json(EMERGENCY_CONTACTS));

export default router;
