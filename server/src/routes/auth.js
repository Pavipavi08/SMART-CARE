import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import { signToken, authRequired, JWT_SECRET } from '../middleware/auth.js';
import { ROLES } from '../config/db.js';

const router = Router();

const PROFILE_TABLE = {
  patient: 'patients', doctor: 'doctors', nurse: 'nurses',
  lab_technician: 'lab_technicians', blood_donor: 'blood_donors',
};

router.post('/register', async (req, res) => {
  try {
    const { email, password, role, full_name, phone, gender, date_of_birth, address,
            specialization, experience_years, qualification, consultation_fee, department, bio,
            license_number, blood_group, weight_kg } = req.body || {};

    if (!email || !password || !role || !full_name) {
      return res.status(400).json({ error: 'email, password, role and full_name are required' });
    }
    if (!ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    if (role === 'doctor' && !specialization) return res.status(400).json({ error: 'Doctor specialization is required' });
    if (role === 'blood_donor' && !blood_group) return res.status(400).json({ error: 'Blood group is required for donors' });

    const emailNorm = email.trim().toLowerCase();
    const exists = await query('SELECT id FROM users WHERE email = $1', [emailNorm]);
    if (exists.rows.length) return res.status(409).json({ error: 'Email already registered' });

    const password_hash = await bcrypt.hash(password, 10);
    const client = await (await import('../config/db.js')).getClient();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO users (email, password_hash, role, full_name, phone, whatsapp_number, gender, date_of_birth, address)
         VALUES ($1,$2,$3,$4,$5,$5,$6,$7,$8) RETURNING id, email, role, full_name`,
        [emailNorm, password_hash, role, full_name, phone || null, gender || null, date_of_birth || null, address || null]
      );
      const user = rows[0];

      const table = PROFILE_TABLE[role];
      if (table === 'patients') {
        await client.query('INSERT INTO patients (user_id, blood_group) VALUES ($1,$2)', [user.id, req.body.blood_group || null]);
      } else if (table === 'doctors') {
        await client.query(
          `INSERT INTO doctors (user_id, specialization, experience_years, qualification, consultation_fee, department, bio)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [user.id, specialization, experience_years || 0, qualification || null, consultation_fee || 0, department || null, bio || null]
        );
      } else if (table === 'nurses') {
        await client.query('INSERT INTO nurses (user_id, license_number, specialization) VALUES ($1,$2,$3)',
          [user.id, license_number || null, specialization || 'General Care']);
      } else if (table === 'lab_technicians') {
        await client.query('INSERT INTO lab_technicians (user_id, license_number, specialization) VALUES ($1,$2,$3)',
          [user.id, license_number || null, specialization || 'Clinical Pathology']);
      } else if (table === 'blood_donors') {
        await client.query('INSERT INTO blood_donors (user_id, blood_group, weight_kg) VALUES ($1,$2,$3)',
          [user.id, blood_group, weight_kg || null]);
      }
      await client.query('COMMIT');
      const token = signToken(user);
      res.status(201).json({ token, user });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally { client.release(); }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'email and password required' });
    const { rows } = await query('SELECT * FROM users WHERE email = $1', [email.trim().toLowerCase()]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    if (!user.is_active) return res.status(403).json({ error: 'Account disabled' });
    const token = signToken(user);
    res.json({ token, user: { id: user.id, email: user.email, role: user.role, full_name: user.full_name, phone: user.phone } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Forgot password — issues a 1-hour reset token. In production this would be
// emailed/WhatsApped; in dev mode the link is returned for demonstration.
router.post('/forgot-password', async (req, res) => {
  const { email } = req.body || {};
  // Always respond OK to avoid account enumeration
  const respond = () => res.json({ ok: true, message: 'If an account exists for this email, a reset link has been generated.' });
  if (!email) return respond();
  const { rows } = await query('SELECT id, email, full_name FROM users WHERE email=$1 AND is_active=TRUE', [email.trim().toLowerCase()]);
  if (!rows[0]) return respond();
  const token = jwt.sign({ id: rows[0].id, purpose: 'pwd_reset' }, JWT_SECRET, { expiresIn: '1h' });
  const link = `${process.env.CLIENT_URL || 'http://localhost:5173'}/reset-password?token=${token}`;
  console.log(`[PASSWORD RESET] ${rows[0].email} (${rows[0].full_name}): ${link}`);
  res.json({ ok: true, message: 'If an account exists for this email, a reset link has been generated.', dev_reset_link: link });
});

router.post('/reset-password', async (req, res) => {
  const { token, password } = req.body || {};
  if (!token || !password) return res.status(400).json({ error: 'token and password required' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.purpose !== 'pwd_reset') return res.status(400).json({ error: 'Invalid reset token' });
    await query('UPDATE users SET password_hash=$2, updated_at=NOW() WHERE id=$1', [payload.id, await bcrypt.hash(password, 10)]);
    res.json({ ok: true, message: 'Password updated. Please login.' });
  } catch {
    res.status(400).json({ error: 'Reset link is invalid or has expired' });
  }
});

router.get('/me', authRequired, async (req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.email, u.role, u.full_name, u.phone, u.gender, u.date_of_birth, u.address, u.avatar_url,
            p.blood_group, p.allergies
     FROM users u LEFT JOIN patients p ON p.user_id = u.id WHERE u.id = $1`, [req.user.id]);
  res.json(rows[0]);
});

router.put('/me', authRequired, async (req, res) => {
  const { full_name, phone, gender, date_of_birth, address } = req.body || {};
  await query('UPDATE users SET full_name=COALESCE($2,full_name), phone=COALESCE($3,phone), gender=COALESCE($4,gender), date_of_birth=COALESCE($5,date_of_birth), address=COALESCE($6,address), updated_at=NOW() WHERE id=$1',
    [req.user.id, full_name, phone, gender, date_of_birth, address]);
  res.json({ ok: true });
});

router.get('/dashboard', authRequired, async (req, res) => {
  const role = req.user.role;
  const out = { role };
  try {
    if (role === 'patient') {
      const pid = (await query('SELECT id FROM patients WHERE user_id=$1', [req.user.id])).rows[0]?.id;
      if (pid) {
        out.upcoming = (await query(
          `SELECT a.id, a.appointment_date, a.start_time, a.type, a.status, d.specialization, u.full_name AS doctor_name, d.consultation_fee
           FROM appointments a JOIN doctors d ON d.id=a.doctor_id JOIN users u ON u.id=d.user_id
           WHERE a.patient_id=$1 AND a.appointment_date >= CURRENT_DATE AND a.status NOT IN ('cancelled','completed')
           ORDER BY a.appointment_date, a.start_time LIMIT 5`, [pid])).rows;
        out.pendingWheelchairs = (await query(
          `SELECT id, booking_date, status, wheelchair_number FROM wheelchair_bookings WHERE patient_id=$1 AND status IN ('pending','approved') ORDER BY booking_date DESC LIMIT 5`, [pid])).rows;
      }
    } else if (role === 'doctor') {
      const did = (await query('SELECT id FROM doctors WHERE user_id=$1', [req.user.id])).rows[0]?.id;
      if (did) {
        out.todayCount = (await query(
          `SELECT COUNT(*) FROM appointments WHERE doctor_id=$1 AND appointment_date=CURRENT_DATE AND status NOT IN ('cancelled')`, [did])).rows[0].count;
        out.todayAppointments = (await query(
          `SELECT a.id, a.start_time, a.end_time, a.type, a.status, u.full_name AS patient_name
           FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN users u ON u.id=p.user_id
           WHERE a.doctor_id=$1 AND a.appointment_date=CURRENT_DATE ORDER BY a.start_time`, [did])).rows;
      }
    } else if (role === 'admin') {
      for (const [k, t] of [['patients','patients'],['doctors','doctors'],['nurses','nurses'],['labTechs','lab_technicians']]) {
        out[k] = (await query(`SELECT COUNT(*) FROM users WHERE role='${t === 'patients' ? 'patient' : t === 'lab_technicians' ? 'lab_technician' : t}' AND is_active=TRUE`)).rows[0].count;
      }
      out.todayAppointments = (await query(`SELECT COUNT(*) FROM appointments WHERE appointment_date=CURRENT_DATE`)).rows[0].count;
    }
  } catch (e) { out.error = e.message; }
  res.json(out);
});

export default router;
