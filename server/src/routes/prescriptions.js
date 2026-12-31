import { Router } from 'express';
import { query } from '../config/db.js';
import { authRequired, requireRole, getProfileId } from '../middleware/auth.js';

const router = Router();
router.use(authRequired);

// Doctor issues prescription; patient views own prescriptions
router.get('/', async (req, res) => {
  const role = req.user.role;
  let sql = `SELECT pr.*, u.full_name AS doctor_name, u2.full_name AS patient_name
             FROM prescriptions pr
             JOIN doctors d ON d.id=pr.doctor_id JOIN users u ON u.id=d.user_id
             JOIN patients p ON p.id=pr.patient_id JOIN users u2 ON u2.id=p.user_id`;
  if (role === 'patient') {
    const pid = await getProfileId(req, res);
    sql += ' WHERE pr.patient_id=$1';
    const { rows } = await query(sql + ' ORDER BY pr.issued_at DESC', [pid]);
    return res.json(rows);
  } else if (role === 'doctor') {
    const did = await getProfileId(req, res);
    sql += ' WHERE pr.doctor_id=$1';
    const { rows } = await query(sql + ' ORDER BY pr.issued_at DESC', [did]);
    return res.json(rows);
  } else if (role === 'admin') {
    const { rows } = await query(sql + ' ORDER BY pr.issued_at DESC LIMIT 200');
    return res.json(rows);
  }
  res.status(403).json({ error: 'Not permitted' });
});

router.post('/', requireRole('doctor','admin'), async (req, res) => {
  const { patient_id, appointment_id, diagnosis, notes, medicines = [] } = req.body || {};
  if (!patient_id) return res.status(400).json({ error: 'patient_id required' });
  const did = req.user.role === 'doctor' ? await getProfileId(req, res) : null;
  const doctorId = did || (await query('SELECT id FROM doctors LIMIT 1')).rows[0]?.id;
  if (!doctorId) return res.status(400).json({ error: 'No doctor profile found' });
  const { rows } = await query(
    `INSERT INTO prescriptions (patient_id, doctor_id, appointment_id, diagnosis, notes, medicines)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [patient_id, doctorId, appointment_id || null, diagnosis || null, notes || null, JSON.stringify(medicines)]);
  res.status(201).json(rows[0]);
});

// Patient medical history / records
router.get('/records', async (req, res) => {
  const pid = await getProfileId(req, res);
  const { rows } = await query(
    `SELECT mr.*, u.full_name AS created_by_name FROM medical_records mr
     LEFT JOIN users u ON u.id=mr.created_by WHERE mr.patient_id=$1 ORDER BY mr.created_at DESC`, [pid]);
  res.json(rows);
});

router.post('/records', requireRole('doctor','admin','patient'), async (req, res) => {
  const { patient_id, record_type, title, content } = req.body || {};
  let pid = patient_id;
  if (req.user.role === 'patient') pid = await getProfileId(req, res);
  if (!pid) return res.status(400).json({ error: 'patient_id required' });
  if (req.user.role === 'patient') {
    const mine = await getProfileId(req, res);
    if (pid !== mine) return res.status(403).json({ error: 'Cannot create records for other patients' });
  }
  const { rows } = await query(
    `INSERT INTO medical_records (patient_id, doctor_id, record_type, title, content, created_by)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [pid, req.user.role === 'doctor' ? await getProfileId(req, res) : null,
     record_type || 'note', title || null, content || null, req.user.id]);
  res.status(201).json(rows[0]);
});

export default router;
