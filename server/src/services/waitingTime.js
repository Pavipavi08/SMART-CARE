import { query } from '../config/db.js';

// Waiting time estimation service.
// Uses a moving-average model over historical consultation durations plus
// live queue state. Returns estimates, not guarantees.

// Average consultation duration (minutes) for a doctor, learned from completed
// appointments joined with queue completion timestamps where available.
export async function avgConsultMinutes(doctorId) {
  const { rows } = await query(
    `SELECT AVG(EXTRACT(EPOCH FROM (q.completed_at - q.checked_in_at))/60) AS avg_min
     FROM waiting_queue q
     JOIN appointments a ON a.id = q.appointment_id
     WHERE q.doctor_id = $1 AND q.status = 'completed' AND q.completed_at IS NOT NULL
       AND a.appointment_date >= CURRENT_DATE - INTERVAL '90 days'`,
    [doctorId]
  );
  const fallback = 20; // default consult length when no history
  return rows[0]?.avg_min && rows[0].avg_min > 0 ? Math.round(rows[0].avg_min) : fallback;
}

// Estimated remaining time for one queue entry, based on status and avg duration.
async function remainingMinutes(entry, avgMin) {
  if (entry.status === 'in_consultation') {
    // assume consultation started ~avgMin/2 ago on average
    return Math.max(5, Math.round(avgMin * 0.5));
  }
  return avgMin;
}

// Predict wait for a specific queue entry (by appointment id).
export async function predictWaitForAppointment(appointmentId) {
  const { rows } = await query(
    `SELECT q.*, a.doctor_id FROM waiting_queue q JOIN appointments a ON a.id=q.appointment_id
     WHERE q.appointment_id = $1`, [appointmentId]
  );
  if (!rows[0]) return null;
  const entry = rows[0];
  const avgMin = await avgConsultMinutes(entry.doctor_id);
  const { rows: ahead } = await query(
    `SELECT * FROM waiting_queue WHERE doctor_id = $1 AND status IN ('waiting','in_consultation','called')
     AND position < $2 ORDER BY position`,
    [entry.doctor_id, entry.position]
  );
  let total = 0;
  for (const e of ahead) total += await remainingMinutes(e, avgMin);
  return { estimated_wait_min: Math.round(total), position: entry.position, avg_consult_min: avgMin };
}

// Live queue status for a doctor on a date.
export async function queueStatus(doctorId, date) {
  const { rows } = await query(
    `SELECT q.id, q.position, q.status, q.estimated_wait_min, q.checked_in_at,
            p.user_id AS patient_user_id, u.full_name AS patient_name
     FROM waiting_queue q
     JOIN patients p ON p.id = q.patient_id
     JOIN users u ON u.id = p.user_id
     JOIN appointments a ON a.id = q.appointment_id
     WHERE q.doctor_id = $1 AND a.appointment_date = $2
       AND q.status IN ('waiting','called','in_consultation')
     ORDER BY q.position`,
    [doctorId, date]
  );
  const avgMin = await avgConsultMinutes(doctorId);
  // recompute estimates dynamically
  let cumulative = 0;
  for (const r of rows) {
    r.estimated_wait_min = r.status === 'completed' ? 0 : Math.round(cumulative);
    cumulative += r.status === 'in_consultation' ? avgMin * 0.5 : avgMin;
  }
  return { queue: rows, average_consult_minutes: avgMin };
}

// Recompute and store estimates for all waiting entries of a doctor today.
export async function refreshEstimates(doctorId, date) {
  const { queue } = await queueStatus(doctorId, date);
  for (const r of queue) {
    await query('UPDATE waiting_queue SET estimated_wait_min = $1 WHERE id = $2', [r.estimated_wait_min, r.id]);
  }
}
