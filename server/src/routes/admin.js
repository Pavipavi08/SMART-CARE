import { Router } from 'express';
import { query } from '../config/db.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import { queueStatus } from '../services/waitingTime.js';

const router = Router();
router.use(authRequired, requireRole('admin'));

router.get('/analytics', async (req, res) => {
  const count = async (sql) => Number((await query(sql)).rows[0].count);

  const [
    totalPatients, totalDoctors, totalNurses, totalLabTechs, totalDonors,
    todayAppointments, totalAppointments, cancelledAppointments,
    pendingWheelchairs, activeConsultations, pendingNurseBookings,
    openBloodRequests, lowStockMedicines, pendingLabReports, accidentReportsOpen,
    whatsappSent, whatsappFailed,
  ] = await Promise.all([
    count(`SELECT COUNT(*) FROM users WHERE role='patient' AND is_active=TRUE`),
    count(`SELECT COUNT(*) FROM users WHERE role='doctor' AND is_active=TRUE`),
    count(`SELECT COUNT(*) FROM users WHERE role='nurse' AND is_active=TRUE`),
    count(`SELECT COUNT(*) FROM users WHERE role='lab_technician' AND is_active=TRUE`),
    count(`SELECT COUNT(*) FROM blood_donors`),
    count(`SELECT COUNT(*) FROM appointments WHERE appointment_date=CURRENT_DATE AND status != 'cancelled'`),
    count(`SELECT COUNT(*) FROM appointments`),
    count(`SELECT COUNT(*) FROM appointments WHERE status='cancelled'`),
    count(`SELECT COUNT(*) FROM wheelchair_bookings WHERE status IN ('pending','approved')`),
    count(`SELECT COUNT(*) FROM video_consultations WHERE status='active'`),
    count(`SELECT COUNT(*) FROM nurse_bookings WHERE status='pending'`),
    count(`SELECT COUNT(*) FROM blood_requests WHERE status='open'`),
    count(`SELECT COUNT(*) FROM medicines WHERE is_active=TRUE AND stock_quantity <= min_stock_level`),
    count(`SELECT COUNT(*) FROM lab_reports WHERE status='pending_verification'`),
    count(`SELECT COUNT(*) FROM accident_reports WHERE status IN ('reported','acknowledged','in_progress')`),
    count(`SELECT COUNT(*) FROM whatsapp_notifications WHERE status IN ('sent','delivered','read')`),
    count(`SELECT COUNT(*) FROM whatsapp_notifications WHERE status='failed'`),
  ]);

  const appointmentsByDay = (await query(
    `SELECT appointment_date AS day, COUNT(*) AS count FROM appointments
     WHERE appointment_date >= CURRENT_DATE - INTERVAL '13 days' GROUP BY appointment_date ORDER BY appointment_date`)).rows;

  const appointmentsByType = (await query(
    `SELECT type, COUNT(*) AS count FROM appointments GROUP BY type`)).rows;

  const revenue = (await query(
    `SELECT COALESCE(SUM(total_amount),0) AS total FROM medicine_orders WHERE status != 'cancelled'`)).rows[0].total;
  const labRevenue = (await query(
    `SELECT COALESCE(SUM(total_amount),0) AS total FROM lab_test_bookings WHERE payment_status='paid'`)).rows[0].total;

  const bloodInventory = (await query('SELECT * FROM blood_inventory ORDER BY blood_group')).rows;

  // live queues per doctor today
  const doctors = (await query(
    `SELECT d.id, u.full_name FROM doctors d JOIN users u ON u.id=d.user_id WHERE u.is_active=TRUE`)).rows;
  const queues = [];
  for (const doc of doctors.slice(0, 20)) {
    const q = await queueStatus(doc.id, new Date().toISOString().slice(0, 10));
    if (q.queue.length) queues.push({ doctor_id: doc.id, doctor_name: doc.full_name, waiting: q.queue.length, queue: q.queue });
  }

  res.json({
    totals: {
      patients: totalPatients, doctors: totalDoctors, nurses: totalNurses,
      labTechnicians: totalLabTechs, bloodDonors: totalDonors,
      todayAppointments, totalAppointments, cancelledAppointments,
      pendingWheelchairs, activeVideoConsultations: activeConsultations,
      pendingNurseBookings, openBloodRequests, lowStockMedicines,
      pendingLabReports, openAccidentReports: accidentReportsOpen,
      whatsappSent, whatsappFailed,
      revenue: Number(revenue) + Number(labRevenue),
    },
    appointmentsByDay, appointmentsByType, bloodInventory, liveQueues: queues,
  });
});

// User management
router.get('/users', async (req, res) => {
  const { role } = req.query;
  let sql = `SELECT id, email, role, full_name, phone, is_active, created_at FROM users`;
  const params = [];
  if (role) { params.push(role); sql += ` WHERE role=$1`; }
  sql += ' ORDER BY created_at DESC LIMIT 500';
  res.json((await query(sql, params)).rows);
});

router.put('/users/:id/status', async (req, res) => {
  const { is_active } = req.body || {};
  if (typeof is_active !== 'boolean') return res.status(400).json({ error: 'is_active boolean required' });
  const { rows } = await query('UPDATE users SET is_active=$2, updated_at=NOW() WHERE id=$1 RETURNING id, is_active', [req.params.id, is_active]);
  if (!rows[0]) return res.status(404).json({ error: 'User not found' });
  res.json(rows[0]);
});

export default router;
