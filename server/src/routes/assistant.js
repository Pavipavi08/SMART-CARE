import { Router } from 'express';
import { authRequired, requireRole } from '../middleware/auth.js';
import { chat } from '../services/assistant.js';
import { query } from '../config/db.js';

const router = Router();
router.use(authRequired);

router.post('/chat', async (req, res) => {
  const { message, history } = req.body || {};
  const result = await chat(message, Array.isArray(history) ? history : []);
  res.json(result);
});

// Doctor finder helper for assistant context
router.get('/doctors', async (req, res) => {
  const { specialization } = req.query;
  let sql = `SELECT d.id, u.full_name, d.specialization, d.experience_years, d.consultation_fee, d.department
             FROM doctors d JOIN users u ON u.id=d.user_id WHERE u.is_active=TRUE`;
  const params = [];
  if (specialization) { params.push(`%${specialization}%`); sql += ` AND (d.specialization ILIKE $1 OR d.department ILIKE $1)`; }
  res.json((await query(sql + ' ORDER BY d.experience_years DESC LIMIT 20', params)).rows);
});

export default router;
