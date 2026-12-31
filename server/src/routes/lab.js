import { Router } from 'express';
import crypto from 'crypto';
import { query, getClient } from '../config/db.js';
import { authRequired, requireRole, getProfileId } from '../middleware/auth.js';
import { genCode, genToken } from '../utils/ids.js';
import { notify } from '../services/notify.js';
import { sendWhatsApp, notifyReportReady } from '../services/whatsapp.js';
import { generateLabReportPdf } from '../services/pdf.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'reports');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const router = Router();

// ---------- TEST CATALOG (public) ----------
router.get('/tests', async (req, res) => {
  const { category, q } = req.query;
  let sql = 'SELECT * FROM lab_tests WHERE is_active=TRUE';
  const params = [];
  if (category) { params.push(category); sql += ` AND category=$${params.length}`; }
  if (q) { params.push(`%${q}%`); sql += ` AND (name ILIKE $${params.length} OR description ILIKE $${params.length})`; }
  sql += ' ORDER BY category, name';
  res.json((await query(sql, params)).rows);
});

router.use(authRequired);

// ---------- BOOKING ----------
router.post('/bookings', requireRole('patient'), async (req, res) => {
  const { test_ids, booking_date, booking_time, lab_location, report_shared_consent = false } = req.body || {};
  if (!Array.isArray(test_ids) || !test_ids.length || !booking_date || !booking_time) {
    return res.status(400).json({ error: 'test_ids, booking_date and booking_time required' });
  }
  const pid = await getProfileId(req, res);
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const tests = await client.query('SELECT * FROM lab_tests WHERE id = ANY($1) AND is_active=TRUE', [test_ids]);
    if (tests.rows.length !== test_ids.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'One or more tests not found' });
    }
    const total = tests.rows.reduce((s, t) => s + Number(t.price), 0);
    const bookingId = genCode('LAB', 10);
    const { rows } = await client.query(
      `INSERT INTO lab_test_bookings (booking_id, patient_id, lab_location, booking_date, booking_time, total_amount, report_shared_consent)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [bookingId, pid, lab_location || 'Main Laboratory', booking_date, booking_time, total, !!report_shared_consent]);
    const booking = rows[0];
    for (const t of tests.rows) {
      await client.query('INSERT INTO lab_booking_tests (booking_id, test_id, price) VALUES ($1,$2,$3)',
        [booking.id, t.id, t.price]);
    }
    await client.query('COMMIT');

    // WhatsApp booking confirmation
    const pu = (await query('SELECT u.phone, u.whatsapp_number, u.id FROM patients p JOIN users u ON u.id=p.user_id WHERE p.id=$1', [pid])).rows[0];
    if (pu) {
      await sendWhatsApp({
        userId: pu.id, phone: pu.whatsapp_number || pu.phone,
        templateName: 'lab_booking_confirmed', messageType: 'lab_booking_confirmed',
        relatedEntityType: 'lab_test_booking', relatedEntityId: booking.id,
        bodyParams: [booking.booking_id, booking.booking_date, booking.booking_time],
      });
    }
    res.status(201).json({ ...booking, tests: tests.rows });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally { client.release(); }
});

// Patient's bookings + staff views
router.get('/bookings', async (req, res) => {
  const role = req.user.role;
  let sql = `SELECT b.*, u.full_name AS patient_name, u.phone AS patient_phone,
             (SELECT json_agg(json_build_object('name', t.name, 'price', bt.price))
              FROM lab_booking_tests bt JOIN lab_tests t ON t.id=bt.test_id WHERE bt.booking_id=b.id) AS tests
             FROM lab_test_bookings b JOIN patients p ON p.id=b.patient_id JOIN users u ON u.id=p.user_id`;
  const params = [];
  if (role === 'patient') { const pid = await getProfileId(req, res); sql += ' WHERE b.patient_id=$1'; params.push(pid); }
  else if (role === 'lab_technician') { /* sees all lab bookings */ }
  else if (role === 'admin') { /* all */ }
  else return res.status(403).json({ error: 'Not permitted' });
  if (req.query.status) { params.push(req.query.status); sql += ` AND b.status=$${params.length}`; }
  sql += ' ORDER BY b.booking_date DESC, b.booking_time DESC LIMIT 300';
  res.json((await query(sql, params)).rows);
});

router.get('/bookings/:id', async (req, res) => {
  const role = req.user.role;
  const { rows } = await query(
    `SELECT b.*, u.full_name AS patient_name, u.phone AS patient_phone, p.blood_group
     FROM lab_test_bookings b JOIN patients p ON p.id=b.patient_id JOIN users u ON u.id=p.user_id
     WHERE b.id=$1`, [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Booking not found' });
  const b = rows[0];
  if (role === 'patient') {
    const pid = await getProfileId(req, res);
    if (b.patient_id !== pid) return res.status(403).json({ error: 'Not your booking' });
  } else if (!['lab_technician','admin','doctor'].includes(role)) {
    return res.status(403).json({ error: 'Not permitted' });
  }
  const tests = await query(
    `SELECT bt.*, t.name, t.code FROM lab_booking_tests bt JOIN lab_tests t ON t.id=bt.test_id WHERE bt.booking_id=$1`, [b.id]);
  const sample = await query('SELECT * FROM lab_samples WHERE booking_id=$1', [b.id]);
  const results = sample.rows[0]
    ? await query('SELECT * FROM lab_results WHERE sample_id=$1', [sample.rows[0].id])
    : { rows: [] };
  const report = await query(`SELECT * FROM lab_reports WHERE booking_id=$1 ORDER BY generated_at DESC LIMIT 1`, [b.id]);
  const wa = await query(`SELECT status, sent_at FROM whatsapp_notifications WHERE related_entity_id=$1 ORDER BY created_at DESC LIMIT 1`, [b.id]);
  res.json({ ...b, tests: tests.rows, sample: sample.rows[0] || null, results: results.rows, report: report.rows[0] || null, whatsapp: wa.rows[0] || null });
});

router.put('/bookings/:id', requireRole('patient','admin'), async (req, res) => {
  const { status } = req.body || {};
  if (!['cancelled'].includes(status)) return res.status(400).json({ error: 'Patients may only cancel bookings' });
  if (req.user.role === 'patient') {
    const pid = await getProfileId(req, res);
    const own = await query('SELECT id FROM lab_test_bookings WHERE id=$1 AND patient_id=$2', [req.params.id, pid]);
    if (!own.rows.length) return res.status(403).json({ error: 'Not your booking' });
  }
  const { rows } = await query('UPDATE lab_test_bookings SET status=$2, updated_at=NOW() WHERE id=$1 RETURNING *', [req.params.id, status]);
  if (!rows[0]) return res.status(404).json({ error: 'Booking not found' });
  res.json(rows[0]);
});

// ---------- SAMPLE COLLECTION (lab technician) ----------
router.post('/bookings/:id/collect', requireRole('lab_technician','admin'), async (req, res) => {
  const { rows } = await query('SELECT * FROM lab_test_bookings WHERE id=$1', [req.params.id]);
  const b = rows[0];
  if (!b) return res.status(404).json({ error: 'Booking not found' });
  if (!['booked','sample_collected'].includes(b.status)) {
    return res.status(400).json({ error: `Cannot collect sample in status '${b.status}'` });
  }
  const trackingId = genCode('SMP', 10);
  const client = await getClient();
  try {
    await client.query('BEGIN');
    let sample = (await client.query('SELECT * FROM lab_samples WHERE booking_id=$1', [b.id])).rows[0];
    if (!sample) {
      sample = (await client.query(
        `INSERT INTO lab_samples (booking_id, tracking_id, collected_by, collected_at, status)
         VALUES ($1,$2,$3,NOW(),'collected') RETURNING *`,
        [b.id, trackingId, req.user.id])).rows[0];
    } else {
      sample = (await client.query(`UPDATE lab_samples SET status='collected', collected_by=$2, collected_at=NOW() WHERE id=$1 RETURNING *`, [sample.id, req.user.id])).rows[0];
    }
    await client.query(`UPDATE lab_test_bookings SET status='sample_collected', updated_at=NOW() WHERE id=$1`, [b.id]);
    await client.query('COMMIT');

    const pu = (await query('SELECT u.id, u.phone, u.whatsapp_number FROM patients p JOIN users u ON u.id=p.user_id WHERE p.id=$1', [b.patient_id])).rows[0];
    if (pu) {
      await notify(pu.id, 'Sample Collected', `Your sample ${sample.tracking_id} was collected. Testing in progress.`, 'lab', 'lab_sample', sample.id);
      await sendWhatsApp({
        userId: pu.id, phone: pu.whatsapp_number || pu.phone,
        templateName: 'sample_collected', messageType: 'sample_collected',
        relatedEntityType: 'lab_sample', relatedEntityId: sample.id,
        bodyParams: [sample.tracking_id, b.booking_id],
      });
    }
    res.json(sample);
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally { client.release(); }
});

// ---------- RESULTS ENTRY ----------
router.post('/samples/:sampleId/results', requireRole('lab_technician','admin'), async (req, res) => {
  const { results } = req.body || {}; // [{test_id, measured_value, unit, reference_range, is_abnormal}]
  if (!Array.isArray(results) || !results.length) return res.status(400).json({ error: 'results array required' });
  const sample = (await query('SELECT * FROM lab_samples WHERE id=$1', [req.params.sampleId])).rows[0];
  if (!sample) return res.status(404).json({ error: 'Sample not found' });
  const client = await getClient();
  try {
    await client.query('BEGIN');
    for (const r of results) {
      const t = await client.query('SELECT name FROM lab_tests WHERE id=$1', [r.test_id]);
      await client.query(
        `INSERT INTO lab_results (sample_id, test_id, test_name, measured_value, unit, reference_range, is_abnormal, entered_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [sample.id, r.test_id, t.rows[0]?.name || 'Test', r.measured_value, r.unit || null, r.reference_range || null, !!r.is_abnormal, req.user.id]);
    }
    await client.query(`UPDATE lab_samples SET status='tested' WHERE id=$1`, [sample.id]);
    await client.query(`UPDATE lab_test_bookings SET status='processing', updated_at=NOW() WHERE id=$1`, [sample.booking_id]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally { client.release(); }
});

router.get('/samples/:sampleId/results', requireRole('lab_technician','admin','patient'), async (req, res) => {
  const sample = (await query('SELECT * FROM lab_samples WHERE id=$1', [req.params.sampleId])).rows[0];
  if (!sample) return res.status(404).json({ error: 'Sample not found' });
  if (req.user.role === 'patient') {
    const pid = await getProfileId(req, res);
    const own = await query('SELECT patient_id FROM lab_test_bookings WHERE id=$1', [sample.booking_id]);
    if (own.rows[0]?.patient_id !== pid) return res.status(403).json({ error: 'Not your sample' });
  }
  const { rows } = await query('SELECT * FROM lab_results WHERE sample_id=$1 ORDER BY test_name', [sample.id]);
  res.json(rows);
});

// ---------- REPORT GENERATION / VERIFICATION / PUBLISH ----------
router.post('/bookings/:id/report', requireRole('lab_technician','admin'), async (req, res) => {
  const b = (await query('SELECT * FROM lab_test_bookings WHERE id=$1', [req.params.id])).rows[0];
  if (!b) return res.status(404).json({ error: 'Booking not found' });
  const sample = (await query('SELECT * FROM lab_samples WHERE booking_id=$1', [b.id])).rows[0];
  if (!sample) return res.status(400).json({ error: 'No sample collected yet' });
  const resCount = await query('SELECT COUNT(*) FROM lab_results WHERE sample_id=$1', [sample.id]);
  if (Number(resCount.rows[0].count) === 0) return res.status(400).json({ error: 'Enter results before generating report' });

  // generate PDF
  const pdf = await generateLabReportPdf(b.id);
  const fileName = `${b.booking_id}-${Date.now()}.pdf`;
  fs.writeFileSync(path.join(UPLOAD_DIR, fileName), pdf);
  const reportUrl = `/uploads/reports/${fileName}`;

  const { rows } = await query(
    `INSERT INTO lab_reports (booking_id, sample_id, report_url, status, generated_by)
     VALUES ($1,$2,$3,'pending_verification',$4) RETURNING *`,
    [b.id, sample.id, reportUrl, req.user.id]);
  res.status(201).json(rows[0]);
});

router.put('/reports/:id/review', requireRole('lab_technician','admin'), async (req, res) => {
  const { action, remarks } = req.body || {};
  if (!['approved','rejected'].includes(action)) return res.status(400).json({ error: 'action must be approved or rejected' });
  const report = (await query('SELECT * FROM lab_reports WHERE id=$1', [req.params.id])).rows[0];
  if (!report) return res.status(404).json({ error: 'Report not found' });
  if (report.status !== 'pending_verification' && report.status !== 'draft') {
    return res.status(400).json({ error: `Report already ${report.status}` });
  }
  const client = await getClient();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO lab_report_approvals (report_id, approved_by, action, remarks) VALUES ($1,$2,$3,$4)`,
      [report.id, req.user.id, action, remarks || null]);
    if (action === 'approved') {
      await client.query(`UPDATE lab_reports SET status='approved' WHERE id=$1`, [report.id]);
      await client.query(`UPDATE lab_test_bookings SET status='report_ready', updated_at=NOW() WHERE id=$1`, [report.booking_id]);
      await client.query(`UPDATE lab_samples SET status='reported' WHERE id=$1`, [report.sample_id]);
    } else {
      await client.query(`UPDATE lab_reports SET status='draft' WHERE id=$1`, [report.id]);
    }
    await client.query('COMMIT');
    res.json({ ok: true, status: action === 'approved' ? 'approved' : 'draft' });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally { client.release(); }
});

// Publish approved report -> WhatsApp notification with secure link
router.post('/reports/:id/publish', requireRole('lab_technician','admin'), async (req, res) => {
  const report = (await query('SELECT * FROM lab_reports WHERE id=$1', [req.params.id])).rows[0];
  if (!report) return res.status(404).json({ error: 'Report not found' });
  if (report.status !== 'approved') return res.status(400).json({ error: 'Report must be approved before publishing' });

  const token = genToken(24);
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24); // 24h
  await query(
    `UPDATE lab_reports SET status='published', published_at=NOW() WHERE id=$1`, [report.id]);
  await query(
    `UPDATE lab_test_bookings SET status='completed', updated_at=NOW() WHERE id=$1`, [report.booking_id]);

  // store token mapping via whatsapp notification secure link
  const booking = (await query('SELECT * FROM lab_test_bookings WHERE id=$1', [report.booking_id])).rows[0];
  const pu = (await query('SELECT u.id, u.phone, u.whatsapp_number FROM patients p JOIN users u ON u.id=p.user_id WHERE p.id=$1', [booking.patient_id])).rows[0];
  let waResult = null;
  if (pu) {
    waResult = await notifyReportReady(pu.id, pu.whatsapp_number || pu.phone, report.booking_id);
    // overwrite secure link with report-token based link
    await query(
      `UPDATE whatsapp_notifications SET secure_link=$1, link_expires_at=$2 WHERE id=$3`,
      [`${process.env.CLIENT_URL || 'http://localhost:5173'}/report/${token}`, expires, waResult.id]);
    await query('INSERT INTO audit_logs (action, entity_type, entity_id, details) VALUES ($1,$2,$3,$4)',
      ['report_published', 'lab_report', report.id, JSON.stringify({ token_hash: crypto.createHash('sha256').update(token).digest('hex') })]);
  }
  await query(
    `INSERT INTO lab_report_approvals (report_id, approved_by, action, remarks) VALUES ($1,$2,'published','Published to patient')`,
    [report.id, req.user.id]);
  if (pu) await notify(pu.id, 'Report Ready', `Your blood test report ${booking.booking_id} is ready. Check WhatsApp or your dashboard.`, 'lab', 'lab_report', report.id);
  res.json({ ok: true, published: true, whatsapp: waResult });
});

// Secure report access via token (no auth — token is the credential)
export const publicReportRouter = Router();
publicReportRouter.get('/:token', async (req, res) => {
  const tokenHash = crypto.createHash('sha256').update(req.params.token).digest('hex');
  // find notification by matching secure link token: we stored raw link; instead match link suffix
  const { rows } = await query(
    `SELECT wn.*, lr.id AS report_id, lr.report_url, lr.status AS report_status, b.booking_id, b.status AS booking_status
     FROM whatsapp_notifications wn
     JOIN lab_test_bookings b ON b.id = wn.related_entity_id
     LEFT JOIN lab_reports lr ON lr.booking_id = b.id AND lr.status='published'
     WHERE wn.secure_link LIKE $1 AND wn.link_expires_at > NOW() AND wn.message_type='lab_report_ready'
     ORDER BY wn.created_at DESC LIMIT 1`,
    [`%/${req.params.token}`]);
  if (!rows[0]) return res.status(404).json({ error: 'Invalid or expired report link' });
  const r = rows[0];
  if (!r.report_id) return res.status(404).json({ error: 'Report not yet published' });
  res.json({ booking_id: r.booking_id, report_url: r.report_url, status: r.report_status });
});

// Reports list for staff dashboard
router.get('/reports', requireRole('lab_technician','admin'), async (req, res) => {
  const { rows } = await query(
    `SELECT lr.*, b.booking_id, u.full_name AS patient_name
     FROM lab_reports lr JOIN lab_test_bookings b ON b.id=lr.booking_id
     JOIN patients p ON p.id=b.patient_id JOIN users u ON u.id=p.user_id
     ORDER BY lr.generated_at DESC LIMIT 200`);
  res.json(rows);
});

// Lab admin stats
router.get('/stats', requireRole('lab_technician','admin'), async (req, res) => {
  const one = async (sql) => (await query(sql)).rows[0].count;
  res.json({
    total_bookings: await one('SELECT COUNT(*) FROM lab_test_bookings'),
    pending_collections: await one(`SELECT COUNT(*) FROM lab_test_bookings WHERE status='booked'`),
    samples_processing: await one(`SELECT COUNT(*) FROM lab_samples WHERE status IN ('collected','processing','tested')`),
    completed_reports: await one(`SELECT COUNT(*) FROM lab_reports WHERE status='published'`),
    awaiting_approval: await one(`SELECT COUNT(*) FROM lab_reports WHERE status='pending_verification'`),
    whatsapp_sent: await one(`SELECT COUNT(*) FROM whatsapp_notifications WHERE message_type='lab_report_ready' AND status IN ('sent','delivered','read')`),
    whatsapp_failed: await one(`SELECT COUNT(*) FROM whatsapp_notifications WHERE status='failed'`),
    consults_from_reports: await one(`SELECT COUNT(*) FROM appointments a JOIN lab_test_bookings b ON b.report_shared_consent=TRUE WHERE a.patient_id=b.patient_id AND a.type='video'`),
  });
});

export default router;
