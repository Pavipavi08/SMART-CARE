import { Router } from 'express';
import { query, getClient } from '../config/db.js';
import { authRequired, requireRole, getProfileId } from '../middleware/auth.js';
import { notify } from '../services/notify.js';

const router = Router();

// List medicines (search) — public catalog
router.get('/medicines', async (req, res) => {
  const { q, category } = req.query;
  let sql = `SELECT * FROM medicines WHERE is_active=TRUE`;
  const params = [];
  if (q) { params.push(`%${q}%`); sql += ` AND (name ILIKE $${params.length} OR generic_name ILIKE $${params.length})`; }
  if (category) { params.push(category); sql += ` AND category=$${params.length}`; }
  sql += ' ORDER BY name LIMIT 200';
  res.json((await query(sql, params)).rows);
});

router.use(authRequired);

// Admin: create/update/delete medicines
router.post('/medicines', requireRole('admin'), async (req, res) => {
  const { name, generic_name, category, price, stock_quantity, min_stock_level, expiry_date, requires_prescription, description } = req.body || {};
  if (!name || price == null) return res.status(400).json({ error: 'name and price required' });
  const { rows } = await query(
    `INSERT INTO medicines (name, generic_name, category, price, stock_quantity, min_stock_level, expiry_date, requires_prescription, description)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [name, generic_name, category, price, stock_quantity ?? 0, min_stock_level ?? 10, expiry_date || null, !!requires_prescription, description]);
  res.status(201).json(rows[0]);
});

router.put('/medicines/:id', requireRole('admin'), async (req, res) => {
  const fields = ['name','generic_name','category','price','stock_quantity','min_stock_level','expiry_date','requires_prescription','description','is_active'];
  const sets = [], params = [req.params.id];
  for (const f of fields) if (req.body[f] !== undefined) { params.push(req.body[f]); sets.push(`${f}=$${params.length}`); }
  if (!sets.length) return res.status(400).json({ error: 'No fields to update' });
  const { rows } = await query(`UPDATE medicines SET ${sets.join(',')}, updated_at=NOW() WHERE id=$1 RETURNING *`, params);
  if (!rows[0]) return res.status(404).json({ error: 'Medicine not found' });
  res.json(rows[0]);
});

router.delete('/medicines/:id', requireRole('admin'), async (req, res) => {
  await query('UPDATE medicines SET is_active=FALSE, updated_at=NOW() WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
});

// Low stock alerts
router.get('/alerts/low-stock', requireRole('admin'), async (req, res) => {
  const { rows } = await query(`SELECT * FROM medicines WHERE is_active=TRUE AND stock_quantity <= min_stock_level ORDER BY stock_quantity`);
  res.json(rows);
});

// Expiring soon (90 days)
router.get('/alerts/expiry', requireRole('admin'), async (req, res) => {
  const { rows } = await query(`SELECT * FROM medicines WHERE is_active=TRUE AND expiry_date IS NOT NULL AND expiry_date <= CURRENT_DATE + INTERVAL '90 days' ORDER BY expiry_date`);
  res.json(rows);
});

// Patient: place order
router.post('/orders', requireRole('patient'), async (req, res) => {
  const { items, delivery_address, prescription_id } = req.body || {};
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'items array required: [{medicine_id, quantity}]' });
  const pid = await getProfileId(req, res);
  // Validate the prescription exists and belongs to this patient
  if (prescription_id) {
    const pr = await query('SELECT id FROM prescriptions WHERE id=$1 AND patient_id=$2', [prescription_id, pid]);
    if (!pr.rows[0]) return res.status(400).json({ error: 'Invalid or unauthorized prescription' });
  }
  const client = await getClient();
  try {
    await client.query('BEGIN');
    let total = 0;
    const enriched = [];
    for (const it of items) {
      const m = await client.query('SELECT * FROM medicines WHERE id=$1 AND is_active=TRUE FOR UPDATE', [it.medicine_id]);
      if (!m.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ error: `Medicine ${it.medicine_id} not found` }); }
      const med = m.rows[0];
      if (med.stock_quantity < it.quantity) { await client.query('ROLLBACK'); return res.status(409).json({ error: `Insufficient stock for ${med.name}` }); }
      if (med.requires_prescription && !prescription_id) { await client.query('ROLLBACK'); return res.status(400).json({ error: `${med.name} requires a prescription` }); }
      await client.query('UPDATE medicines SET stock_quantity = stock_quantity - $1 WHERE id=$2', [it.quantity, med.id]);
      total += Number(med.price) * it.quantity;
      enriched.push({ medicine_id: med.id, quantity: it.quantity, unit_price: med.price });
    }
    const { rows } = await client.query(
      `INSERT INTO medicine_orders (patient_id, prescription_id, total_amount, delivery_address) VALUES ($1,$2,$3,$4) RETURNING *`,
      [pid, prescription_id || null, total, delivery_address || null]);
    const order = rows[0];
    for (const it of enriched) {
      await client.query('INSERT INTO medicine_order_items (order_id, medicine_id, quantity, unit_price) VALUES ($1,$2,$3,$4)',
        [order.id, it.medicine_id, it.quantity, it.unit_price]);
    }
    await client.query('COMMIT');
    res.status(201).json(order);
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally { client.release(); }
});

// Orders list (patient sees own; admin sees all; pharmacy staff = admin)
router.get('/orders', async (req, res) => {
  const role = req.user.role;
  let sql = `SELECT o.*, u.full_name AS patient_name,
             (SELECT json_agg(json_build_object('medicine', m.name, 'quantity', oi.quantity, 'unit_price', oi.unit_price))
              FROM medicine_order_items oi JOIN medicines m ON m.id=oi.medicine_id WHERE oi.order_id=o.id) AS items
             FROM medicine_orders o JOIN patients p ON p.id=o.patient_id JOIN users u ON u.id=p.user_id`;
  const params = [];
  if (role === 'patient') { const pid = await getProfileId(req, res); sql += ' WHERE o.patient_id=$1'; params.push(pid); }
  else if (role !== 'admin') return res.status(403).json({ error: 'Not permitted' });
  sql += ' ORDER BY o.created_at DESC LIMIT 200';
  res.json((await query(sql, params)).rows);
});

router.put('/orders/:id', requireRole('admin','patient'), async (req, res) => {
  const { status } = req.body || {};
  const allowed = ['pending','confirmed','processing','ready','delivered','cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  if (req.user.role === 'patient') {
    const pid = await getProfileId(req, res);
    const own = await query('SELECT id FROM medicine_orders WHERE id=$1 AND patient_id=$2', [req.params.id, pid]);
    if (!own.rows.length) return res.status(403).json({ error: 'Not your order' });
    if (status !== 'cancelled') return res.status(403).json({ error: 'Patients can only cancel orders' });
  }
  const { rows } = await query('UPDATE medicine_orders SET status=$2, updated_at=NOW() WHERE id=$1 RETURNING *', [req.params.id, status]);
  if (!rows[0]) return res.status(404).json({ error: 'Order not found' });
  // notify patient
  const { rows: pu } = await query('SELECT u.id FROM patients p JOIN users u ON u.id=p.user_id WHERE p.id=$1', [rows[0].patient_id]);
  if (pu[0]) await notify(pu[0].id, 'Medicine Order Update', `Order status: ${status}`, 'pharmacy', 'medicine_order', rows[0].id);
  res.json(rows[0]);
});

export default router;
