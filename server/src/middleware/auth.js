import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import dotenv from 'dotenv';
dotenv.config();

export const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

export function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, name: user.full_name },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );
}

export async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const { rows } = await query('SELECT id, email, role, full_name, phone, is_active FROM users WHERE id = $1', [payload.id]);
    if (!rows[0] || !rows[0].is_active) return res.status(401).json({ error: 'Account disabled or not found' });
    req.user = rows[0];
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Access denied. Required role: ${roles.join(' or ')}` });
    }
    next();
  };
}

// Resolve role-specific profile id (doctor_id, nurse_id, etc.)
export async function getProfileId(req, res) {
  const table = { patient: 'patients', doctor: 'doctors', nurse: 'nurses', lab_technician: 'lab_technicians', blood_donor: 'blood_donors' }[req.user.role];
  if (!table) return null;
  const { rows } = await query(`SELECT id FROM ${table} WHERE user_id = $1`, [req.user.id]);
  return rows[0]?.id || null;
}
