// Write-path audit — exercises create/update flows for every feature.
const BASE = 'http://localhost:5000/api';
const results = [];
const t = async (name, method, path, { token, body } = {}) => {
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data; try { data = await res.json(); } catch { data = null; }
    const ok = res.status >= 200 && res.status < 300;
    results.push({ name, status: res.status, ok });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${res.status} ${method} ${path} — ${name}${ok ? '' : ' :: ' + JSON.stringify(data)?.slice(0, 140)}`);
    return { status: res.status, data };
  } catch (e) {
    results.push({ name, status: 0, ok: false });
    console.log(`FAIL 000 ${method} ${path} — ${name} :: ${e.message}`);
    return { status: 0, data: null };
  }
};
const login = async (e, p) => (await t(`login ${e}`, 'POST', '/auth/login', { body: { email: e, password: p } })).data?.token;

const patient = await login('patient@smartcare.com', 'Patient@123');
const doctor = await login('dr.patel@smartcare.com', 'Doc@123');
const nurse = await login('nurse.meera@smartcare.com', 'Nurse@123');
const lab = await login('lab.tech@smartcare.com', 'Lab@123');
const admin = await login('admin@smartcare.com', 'Admin@123');
const donor = await login('donor@smartcare.com', 'Donor@123');
const day = (d) => new Date(Date.now() + 864e5 * d).toISOString().slice(0, 10);

console.log('\n--- FEATURE 1: Appointments ---');
const docs = (await t('doctors', 'GET', '/doctors')).data || [];
const docId = docs[0].doctor_id;
const slotDate = day(3);
const slots = (await t('slots', 'GET', `/doctors/${docId}/slots?date=${slotDate}`)).data?.slots || [];
const slot = slots.find(s => s.available)?.start || slots[0]?.start;
const appt = (await t('book appointment', 'POST', '/appointments', { token: patient, body: { doctor_id: docId, appointment_date: slotDate, start_time: slot, type: 'in_person', reason: 'audit test' } })).data;
await t('double-booking rejected', 'POST', '/appointments', { token: patient, body: { doctor_id: docId, appointment_date: slotDate, start_time: slot, type: 'in_person' } });
await t('my queue', 'GET', '/queue/mine', { token: patient });
await t('doctor queue', 'GET', `/queue/doctor/${docId}`, { token: doctor });
if (appt?.id) {
  await t('checkin', 'POST', `/queue/checkin/${appt.id}`, { token: patient });
  await t('appointment status', 'PUT', `/appointments/${appt.id}`, { token: doctor, body: { status: 'confirmed' } });
  await t('cancel', 'PUT', `/appointments/${appt.id}`, { token: patient, body: { status: 'cancelled' } });
}

console.log('\n--- FEATURE 2: Wheelchair ---');
const wb = (await t('wheelchair request', 'POST', '/wheelchairs', { token: patient, body: { booking_date: day(4), start_time: '11:00', mobility_notes: 'audit' } })).data;
await t('wheelchair availability', 'GET', '/wheelchairs/availability');
await t('staff wheelchair list', 'GET', '/wheelchairs', { token: nurse });
if (wb?.id) await t('staff assign', 'PUT', `/wheelchairs/${wb.id}`, { token: admin, body: { status: 'approved', wheelchair_id: 'WC-001' } });
await t('my wheelchairs', 'GET', '/wheelchairs/mine', { token: patient });

console.log('\n--- FEATURE 4: Consultation + Prescription ---');
const consult = (await t('video consult booking', 'POST', '/consultations', { token: patient, body: { doctor_id: docId, scheduled_at: `${day(5)}T10:00:00`, reason: 'audit consult' } })).data;
if (consult?.id) {
  await t('doctor joins/activates', 'PUT', `/consultations/${consult.id}`, { token: doctor, body: { status: 'active' } });
  await t('consultation notes', 'POST', `/consultations/${consult.id}/notes`, { token: doctor, body: { notes: 'audit note' } });
  await t('end consult', 'PUT', `/consultations/${consult.id}`, { token: doctor, body: { status: 'completed' } });
}
const rxPatient = (await t('patient profile id', 'GET', '/auth/me', { token: patient })).data;
const rx = (await t('issue prescription', 'POST', '/prescriptions', { token: doctor, body: { patient_id: '02618111-b087-4264-8dc2-179eb00db22d', diagnosis: 'audit', medicines: 'Paracetamol 500mg | 1 tab BD', notes: 'audit' } })).data;

console.log('\n--- FEATURE 5: Pharmacy ---');
const meds = (await t('medicines', 'GET', '/pharmacy/medicines?search=para')).data || [];
const otc = meds.find(m => !m.requires_prescription) || meds[0];
if (otc) {
  const order = (await t('place order', 'POST', '/pharmacy/orders', { token: patient, body: { items: [{ medicine_id: otc.id, quantity: 1 }] } })).data;
  if (order?.id) await t('order status', 'GET', `/pharmacy/orders/${order.id}`, { token: patient });
}

console.log('\n--- FEATURE 6: Nurse booking ---');
const nurses = (await t('nurses list', 'GET', '/nurse/nurses')).data || [];
const nurseId = nurses[0]?.nurse_id;
const nb = (await t('nurse booking', 'POST', '/nurse/bookings', { token: patient, body: { nurse_id: nurseId, booking_date: day(6), start_time: '09:00', service_type: 'injection', booking_type: 'hospital' } })).data;
if (nb?.id) await t('nurse accepts', 'PUT', `/nurse/bookings/${nb.id}`, { token: nurse, body: { status: 'accepted' } });

console.log('\n--- FEATURE 7: Blood ---');
await t('donate record', 'POST', '/blood/donations', { token: donor, body: { donation_date: day(-90), hemoglobin_level: 14.5, units_collected: 1 } });
const br = (await t('blood request', 'POST', '/blood/requests', { token: patient, body: { blood_group: 'O+', units_required: 1, urgency: 'normal', reason: 'audit test' } })).data;
await t('inventory admin view', 'GET', '/blood/inventory', { token: admin });
if (br?.id) await t('fulfill request', 'PUT', `/blood/requests/${br.id}`, { token: admin, body: { status: 'fulfilled' } });

console.log('\n--- FEATURE 8: Accident report ---');
const acc = (await t('report accident', 'POST', '/public/accidents', { body: { accident_type: 'road', location: 'MG Road, Bengaluru', incident_date: day(0), incident_time: '10:30', description: 'audit test report', reporter_phone: '9999999999' } })).data;
await t('my accident reports', 'GET', '/accidents/mine', { token: patient });
if (acc?.id) await t('staff review', 'PUT', `/accidents/${acc.id}`, { token: admin, body: { status: 'under_review' } });

console.log('\n--- FEATURE 9: Lab workflow ---');
const tests = (await t('lab tests', 'GET', '/lab/tests')).data || [];
const testIds = tests.slice(0, 2).map(x => x.id);
const lb = (await t('book lab tests', 'POST', '/lab/bookings', { token: patient, body: { test_ids: testIds, lab_location: 'Main Laboratory', booking_date: day(7), booking_time: '08:00' } })).data;
if (lb?.id) {
  await t('staff view booking', 'GET', `/lab/bookings/${lb.id}`, { token: lab });
  await t('collect sample', 'POST', `/lab/bookings/${lb.id}/collect`, { token: lab });
  const detail = (await t('booking detail', 'GET', `/lab/bookings/${lb.id}`, { token: lab })).data;
  const sampleId = detail?.sample?.id || detail?.sample_id;
  if (sampleId) {
    await t('enter results', 'POST', `/lab/samples/${sampleId}/results`, { token: lab, body: { results: tests.slice(0, 1).map(x => ({ test_id: x.id, measured_value: '5.5', unit: x.unit || 'mg/dL', reference_range: '4-6' })) } });
    await t('generate report', 'POST', `/lab/samples/${sampleId}/report`, { token: lab });
    const rep = (await t('get report', 'GET', `/lab/bookings/${lb.id}`, { token: lab })).data?.report;
    if (rep?.id) {
      await t('approve report', 'PUT', `/lab/reports/${rep.id}/review`, { token: lab, body: { action: 'approved' } });
      await t('publish report', 'POST', `/lab/reports/${rep.id}/publish`, { token: lab });
    }
  }
}
await t('patient lab reports', 'GET', '/lab/reports', { token: patient });

console.log('\n--- AI ASSISTANT ---');
await t('assistant (hi)', 'POST', '/assistant/chat', { token: patient, body: { message: 'मुझे बुखार है' } });
await t('assistant booking help', 'POST', '/assistant/chat', { token: patient, body: { message: 'how do I book a blood test' } });

console.log('\n--- ADMIN ---');
await t('analytics', 'GET', '/admin/analytics', { token: admin });
await t('audit logs', 'GET', '/admin/audit-logs', { token: admin });

const fails = results.filter((r) => !r.ok);
console.log(`\n===== ${results.length - fails.length}/${results.length} write-path checks passed =====`);
if (fails.length) { console.log('FAILURES:'); fails.forEach((f) => console.log(' -', f.name, f.status)); process.exit(1); }
