// Re-audit of previously failed paths with correct IDs/endpoints.
const BASE = 'http://localhost:5000/api';
const DRPATEL = 'e6a36b4b-599e-4708-8510-00f9a5f1c734';
const t = async (name, method, path, { token, body, expect } = {}) => {
  const res = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data; try { data = await res.json(); } catch { data = null; }
  const ok = expect ? res.status === expect : res.status < 400;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${res.status} ${method} ${path} — ${name}${ok ? '' : ' :: ' + JSON.stringify(data)?.slice(0, 140)}`);
  return { status: res.status, data };
};
const login = async (e, p) => (await t(`login ${e}`, 'POST', '/auth/login', { body: { email: e, password: p } })).data?.token;
const patient = await login('patient@smartcare.com', 'Patient@123');
const doctor = await login('dr.patel@smartcare.com', 'Doc@123');
const nurse = await login('nurse.meera@smartcare.com', 'Nurse@123');
const lab = await login('lab.tech@smartcare.com', 'Lab@123');
const admin = await login('admin@smartcare.com', 'Admin@123');
const day = (d) => new Date(Date.now() + 864e5 * d).toISOString().slice(0, 10);

console.log('\n--- Doctor-scoped flows (Dr. Patel) ---');
await t('doctor own queue', 'GET', `/queue/doctor/${DRPATEL}`, { token: doctor });
// book appointment TODAY for checkin
const today = day(0);
const slots = (await t('today slots', 'GET', `/doctors/${DRPATEL}/slots?date=${today}`)).data?.slots || [];
const free = slots.find(s => s.available)?.start;
if (free) {
  const appt = (await t('book today appt', 'POST', '/appointments', { token: patient, body: { doctor_id: DRPATEL, appointment_date: today, start_time: free, type: 'in_person', reason: 'audit' } })).data;
  if (appt?.id) {
    await t('checkin today', 'POST', `/queue/checkin/${appt.id}`, { token: patient });
    const q = (await t('queue mine', 'GET', '/queue/mine', { token: patient })).data;
    if (q?.id) {
      await t('doctor call next', 'POST', `/queue/${q.id}/call`, { token: doctor });
      await t('doctor start', 'POST', `/queue/${q.id}/start`, { token: doctor });
      await t('doctor complete', 'POST', `/queue/${q.id}/complete`, { token: doctor });
    }
    await t('doctor confirm appt', 'PUT', `/appointments/${appt.id}`, { token: doctor, body: { status: 'confirmed' } });
  }
} else console.log('SKIP no free slots today');

console.log('\n--- Consult lifecycle (Dr. Patel) ---');
const consult = (await t('book consult', 'POST', '/consultations', { token: patient, body: { doctor_id: DRPATEL, scheduled_at: `${day(5)}T11:00:00` } })).data;
if (consult?.id) {
  await t('doctor activate', 'PUT', `/consultations/${consult.id}`, { token: doctor, body: { status: 'active' } });
  const notes = await fetch(`${BASE}/consultations/${consult.id}/notes`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctor}` }, body: JSON.stringify({ notes: 'audit' }) });
  console.log(`${notes.status < 300 ? 'PASS' : 'FAIL'} ${notes.status} POST /consultations/:id/notes`);
  await t('doctor complete consult', 'PUT', `/consultations/${consult.id}`, { token: doctor, body: { status: 'completed' } });
}

console.log('\n--- Wheelchair ---');
await t('wheelchair availability (auth)', 'GET', '/wheelchairs/availability', { token: patient });

console.log('\n--- Pharmacy order detail via list ---');
const orders = (await t('my orders', 'GET', '/pharmacy/orders', { token: patient })).data || [];
console.log(`  (${orders.length} orders visible to patient)`);

console.log('\n--- Blood request fulfill (fixed) ---');
const reqs = (await t('blood requests', 'GET', '/blood/requests', { token: admin })).data || [];
const open = reqs.find(r => r.status === 'open');
if (open) await t('fulfill request', 'PUT', `/blood/requests/${open.id}`, { token: admin, body: { status: 'fulfilled' } });

console.log('\n--- Accident status (valid values) ---');
const accs = (await t('accidents', 'GET', '/accidents', { token: admin })).data || [];
const rep = accs.find(a => a.status === 'reported') || accs[0];
if (rep) {
  await t('acknowledge', 'PUT', `/accidents/${rep.id}`, { token: admin, body: { status: 'acknowledged' } });
  await t('in progress', 'PUT', `/accidents/${rep.id}`, { token: admin, body: { status: 'in_progress' } });
  await t('resolve', 'PUT', `/accidents/${rep.id}`, { token: admin, body: { status: 'resolved' } });
}

console.log('\n--- Lab report generation (correct path) ---');
const tests = (await t('lab tests', 'GET', '/lab/tests')).data || [];
const lb = (await t('book lab', 'POST', '/lab/bookings', { token: patient, body: { test_ids: [tests[0].id], lab_location: 'Main Laboratory', booking_date: day(8), booking_time: '08:30' } })).data;
if (lb?.id) {
  await t('collect', 'POST', `/lab/bookings/${lb.id}/collect`, { token: lab });
  await t('results', 'POST', `/lab/samples/${(await t('detail', 'GET', `/lab/bookings/${lb.id}`, { token: lab })).data?.sample?.id}/results`, { token: lab, body: { results: [{ test_id: tests[0].id, measured_value: '5.4', unit: tests[0].unit || 'mg/dL', reference_range: '4-6' }] } });
  await t('generate report', 'POST', `/lab/bookings/${lb.id}/report`, { token: lab });
  const detail = (await t('detail2', 'GET', `/lab/bookings/${lb.id}`, { token: lab })).data;
  const repId = detail?.report?.id;
  if (repId) {
    await t('approve', 'PUT', `/lab/reports/${repId}/review`, { token: lab, body: { action: 'approved' } });
    const pub = await t('publish', 'POST', `/lab/reports/${repId}/publish`, { token: lab });
    const token2 = pub.data?.secure_token || pub.data?.report?.secure_token;
    if (token2) await t('public report view', 'GET', `/public/reports/${token2}`);
  }
}
await t('patient sees report in booking', 'GET', `/lab/bookings/${lb?.id}`, { token: patient });
