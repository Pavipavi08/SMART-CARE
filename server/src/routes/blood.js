import { Router } from 'express';
import { query, getClient } from '../config/db.js';
import { authRequired, requireRole, getProfileId } from '../middleware/auth.js';
import { notify, notifyRole } from '../services/notify.js';
import { genCode } from '../utils/ids.js';

const router = Router();

// Blood inventory — public read (group-wise unit counts only)
router.get('/inventory', async (req, res) => {
  const { rows } = await query('SELECT blood_group, units_available, minimum_required, location, last_updated FROM blood_inventory ORDER BY blood_group');
  res.json(rows);
});

router.use(authRequired);

// ---------- DONORS ----------
router.get('/donors/me', requireRole('blood_donor'), async (req, res) => {
  const did = await getProfileId(req, res);
  const { rows } = await query(
    `SELECT bd.*, u.full_name, u.phone, u.email FROM blood_donors bd JOIN users u ON u.id=bd.user_id WHERE bd.id=$1`, [did]);
  res.json(rows[0]);
});

router.put('/donors/me', requireRole('blood_donor'), async (req, res) => {
  const { blood_group, weight_kg } = req.body || {};
  const did = await getProfileId(req, res);
  const { rows } = await query('UPDATE blood_donors SET blood_group=COALESCE($2,blood_group), weight_kg=COALESCE($3,weight_kg) WHERE id=$1 RETURNING *',
    [did, blood_group, weight_kg]);
  res.json(rows[0]);
});

router.get('/donors', requireRole('admin'), async (req, res) => {
  const { rows } = await query(
    `SELECT bd.*, u.full_name, u.phone, u.email, u.is_active FROM blood_donors bd JOIN users u ON u.id=bd.user_id ORDER BY bd.created_at DESC`);
  res.json(rows);
});

// Admin verifies donor eligibility
router.put('/donors/:id/verify', requireRole('admin','doctor'), async (req, res) => {
  const { is_eligible } = req.body || {};
  const { rows } = await query(
    `UPDATE blood_donors SET is_eligible=$2, eligibility_verified_by=$3, eligibility_verified_at=NOW() WHERE id=$1 RETURNING *`,
    [req.params.id, !!is_eligible, req.user.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Donor not found' });
  res.json(rows[0]);
});

// ---------- DONATIONS ----------
router.post('/donations', requireRole('blood_donor','admin'), async (req, res) => {
  const { donation_date, hemoglobin_level, units_collected = 1 } = req.body || {};
  let donorId = req.params?.id;
  if (req.user.role === 'blood_donor') donorId = await getProfileId(req, res);
  else donorId = req.body.donor_id;
  if (!donorId) return res.status(400).json({ error: 'donor_id required' });

  const donor = (await query('SELECT * FROM blood_donors WHERE id=$1', [donorId])).rows[0];
  if (!donor) return res.status(404).json({ error: 'Donor not found' });
  if (donor.last_donation_date && new Date(donation_date || Date.now()) - new Date(donor.last_donation_date) < 84 * 86400000) {
    return res.status(400).json({ error: 'Donation interval must be at least 84 days (approx. 3 months) for safety' });
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO blood_donations (donor_id, blood_group, donation_date, units_collected, hemoglobin_level, verified)
       VALUES ($1,$2,$3,$4,$5, FALSE) RETURNING *`,
      [donorId, donor.blood_group, donation_date || new Date().toISOString().slice(0,10), units_collected, hemoglobin_level || null]);
    const donation = rows[0];
    // update donor last donation
    await client.query('UPDATE blood_donors SET last_donation_date=$2 WHERE id=$1', [donorId, donation.donation_date]);
    // add to inventory (verified donations add stock; pending ones tracked separately)
    await client.query(
      `INSERT INTO blood_inventory (blood_group, units_available) VALUES ($1,$2)
       ON CONFLICT (blood_group) DO UPDATE SET units_available = blood_inventory.units_available + $2, last_updated=NOW()`,
      [donor.blood_group, units_collected]);
    // reward points
    await client.query(
      `INSERT INTO donation_rewards (donor_id, donation_id, points, badge, description)
       VALUES ($1,$2,50,'Bronze Donor','Thank you for your donation! +50 points')`,
      [donorId, donation.id]);
    await client.query('COMMIT');
    const du = (await query('SELECT u.id FROM blood_donors bd JOIN users u ON u.id=bd.user_id WHERE bd.id=$1', [donorId])).rows[0];
    if (du) await notify(du.id, 'Donation Recorded', `Your ${donor.blood_group} donation on ${donation.donation_date} was recorded. +50 reward points.`, 'blood_donation', 'blood_donation', donation.id);
    res.status(201).json(donation);
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally { client.release(); }
});

router.get('/donations', async (req, res) => {
  const role = req.user.role;
  let sql = `SELECT bd.*, d.blood_group AS donor_group, u.full_name AS donor_name
             FROM blood_donations bd JOIN blood_donors d ON d.id=bd.donor_id JOIN users u ON u.id=d.user_id`;
  const params = [];
  if (role === 'blood_donor') { const did = await getProfileId(req, res); sql += ' WHERE bd.donor_id=$1'; params.push(did); }
  else if (role === 'patient' || role === 'doctor') return res.status(403).json({ error: 'Not permitted' });
  sql += ' ORDER BY bd.donation_date DESC LIMIT 200';
  res.json((await query(sql, params)).rows);
});

// Staff verifies donation record
router.put('/donations/:id/verify', requireRole('admin','doctor'), async (req, res) => {
  const { verified } = req.body || {};
  const { rows } = await query(
    'UPDATE blood_donations SET verified=$2, verified_by=$3 WHERE id=$1 RETURNING *',
    [req.params.id, !!verified, req.user.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Donation not found' });
  res.json(rows[0]);
});

// ---------- BLOOD INVENTORY ----------
router.put('/inventory/:group', requireRole('admin'), async (req, res) => {
  const { units_available } = req.body || {};
  if (units_available == null) return res.status(400).json({ error: 'units_available required' });
  const { rows } = await query(
    `INSERT INTO blood_inventory (blood_group, units_available, updated_by) VALUES ($1,$2,$3)
     ON CONFLICT (blood_group) DO UPDATE SET units_available=$2, updated_by=$3, last_updated=NOW() RETURNING *`,
    [req.params.group.toUpperCase(), units_available, req.user.id]);
  res.json(rows[0]);
});

// Blood requests (urgent needs)
router.post('/requests', requireRole('admin','doctor','patient'), async (req, res) => {
  const { blood_group, units_required = 1, urgency = 'normal', reason } = req.body || {};
  if (!blood_group) return res.status(400).json({ error: 'blood_group required' });
  let patientId = null;
  if (req.user.role === 'patient') patientId = await getProfileId(req, res);
  const { rows } = await query(
    `INSERT INTO blood_requests (patient_id, blood_group, units_required, urgency, reason, created_by)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [patientId, blood_group.toUpperCase(), units_required, urgency, reason || null, req.user.id]);
  if (urgency !== 'normal') {
    await notifyRole('admin', 'Urgent Blood Request', `URGENT: ${units_required} unit(s) of ${blood_group} needed.`, 'blood_request');
    await notifyRole('blood_donor', 'Blood Needed', `Urgent requirement: ${blood_group} blood (${units_required} unit(s)). Please check eligibility.`, 'blood_request');
  }
  res.status(201).json(rows[0]);
});

router.get('/requests', async (req, res) => {
  const role = req.user.role;
  if (['nurse','lab_technician'].includes(role)) return res.status(403).json({ error: 'Not permitted' });
  let sql = `SELECT br.*, u.full_name AS created_by_name, p2.user_id AS patient_user_id
             FROM blood_requests br LEFT JOIN users u ON u.id=br.created_by
             LEFT JOIN patients p2 ON p2.id=br.patient_id`;
  if (role === 'patient') { const pid = await getProfileId(req, res); sql += ' WHERE br.patient_id=$1 OR br.created_by=$2'; return res.json((await query(sql + ' ORDER BY br.created_at DESC', [pid, req.user.id])).rows); }
  sql += ' ORDER BY br.created_at DESC LIMIT 200';
  res.json((await query(sql)).rows);
});

router.put('/requests/:id', requireRole('admin','doctor'), async (req, res) => {
  const { status } = req.body || {};
  if (!['open','fulfilled','cancelled'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const { rows } = await query(
    `UPDATE blood_requests SET status=$2::varchar, fulfilled_at=CASE WHEN $2::varchar='fulfilled' THEN NOW() ELSE fulfilled_at END WHERE id=$1 RETURNING *`,
    [req.params.id, status]);
  if (!rows[0]) return res.status(404).json({ error: 'Request not found' });
  res.json(rows[0]);
});

// ---------- REWARDS / CERTIFICATES ----------
router.get('/rewards', requireRole('blood_donor'), async (req, res) => {
  const did = await getProfileId(req, res);
  const { rows } = await query('SELECT * FROM donation_rewards WHERE donor_id=$1 ORDER BY created_at DESC', [did]);
  const total = rows.reduce((s, r) => s + r.points, 0);
  res.json({ rewards: rows, total_points: total });
});

// Digital donation certificate data
router.get('/certificates/:donationId', requireRole('blood_donor','admin'), async (req, res) => {
  const { rows } = await query(
    `SELECT bd.*, u.full_name AS donor_name, d.blood_group FROM blood_donations bd
     JOIN blood_donors d ON d.id=bd.donor_id JOIN users u ON u.id=d.user_id WHERE bd.id=$1`,
    [req.params.donationId]);
  if (!rows[0]) return res.status(404).json({ error: 'Donation not found' });
  res.json({ certificate_id: genCode('CERT', 10), ...rows[0] });
});

export default router;
