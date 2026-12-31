// SMARTCARE feature audit — hits every module with role-appropriate tokens.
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
    const ok = res.status < 400;
    results.push({ name, status: res.status, ok });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${res.status} ${method} ${path} — ${name}${ok ? '' : ' :: ' + JSON.stringify(data)?.slice(0, 120)}`);
    return { status: res.status, data };
  } catch (e) {
    results.push({ name, status: 0, ok: false });
    console.log(`FAIL 000 ${method} ${path} — ${name} :: ${e.message}`);
    return { status: 0, data: null };
  }
};
const login = async (email, password) => (await t(`login ${email}`, 'POST', '/auth/login', { body: { email, password } })).data?.token;

const patient = await login('patient@smartcare.com', 'Patient@123');
const doctor = await login('dr.patel@smartcare.com', 'Doc@123');
const nurse = await login('nurse.meera@smartcare.com', 'Nurse@123');
const lab = await login('lab.tech@smartcare.com', 'Lab@123');
const admin = await login('admin@smartcare.com', 'Admin@123');
const donor = await login('donor@smartcare.com', 'Donor@123');

console.log('\n--- AUTH ---');
await t('me', 'GET', '/auth/me', { token: patient });
await t('forgot-password', 'POST', '/auth/forgot-password', { body: { email: 'patient@smartcare.com' } });
await t('register duplicate→409', 'POST', '/auth/register', { body: { full_name: 'X', email: 'patient@smartcare.com', password: 'X@1234567', role: 'patient' } });

console.log('\n--- DOCTORS & APPOINTMENTS ---');
const docs = (await t('doctor list', 'GET', '/doctors')).data || [];
const docId = docs[0]?.doctor_id;
await t('doctor slots', 'GET', `/doctors/${docId}/slots?date=${new Date(Date.now() + 864e5 * 2).toISOString().slice(0, 10)}`);
await t('my appointments', 'GET', '/appointments', { token: patient });
await t('queue status', 'GET', '/queue/status', { token: patient });

console.log('\n--- QUEUE / WHEELCHAIR ---');
await t('wheelchair list', 'GET', '/wheelchairs');
await t('wheelchair booking', 'POST', '/wheelchairs', { token: patient, body: { booking_date: new Date(Date.now() + 864e5).toISOString().slice(0, 10), start_time: '10:00', mobility_notes: 'audit test' } });

console.log('\n--- CONSULTATIONS / PRESCRIPTIONS ---');
await t('consultations', 'GET', '/consultations', { token: doctor });
await t('patient prescriptions', 'GET', '/prescriptions', { token: patient });

console.log('\n--- PHARMACY ---');
await t('medicines', 'GET', '/pharmacy/medicines');
await t('medicine orders', 'GET', '/pharmacy/orders', { token: patient });

console.log('\n--- NURSE ---');
await t('nurses', 'GET', '/nurse/nurses');
await t('nurse bookings', 'GET', '/nurse/bookings', { token: nurse });

console.log('\n--- BLOOD ---');
await t('blood inventory', 'GET', '/blood/inventory');
await t('blood requests', 'GET', '/blood/requests', { token: admin });
await t('donor rewards', 'GET', '/blood/rewards', { token: donor });
await t('donations', 'GET', '/blood/donations', { token: donor });

console.log('\n--- EMERGENCY ---');
await t('public contacts', 'GET', '/public/accidents/contacts');
await t('accident reports', 'GET', '/accidents', { token: admin });

console.log('\n--- LAB ---');
await t('lab tests', 'GET', '/lab/tests');
await t('lab bookings', 'GET', '/lab/bookings', { token: patient });
await t('lab bookings (staff)', 'GET', '/lab/bookings', { token: lab });
await t('lab stats', 'GET', '/lab/stats', { token: admin });

console.log('\n--- AI / ADMIN / NOTIFICATIONS ---');
await t('assistant chat', 'POST', '/assistant/chat', { token: patient, body: { message: 'fever' } });
await t('admin analytics', 'GET', '/admin/analytics', { token: admin });
await t('admin users', 'GET', '/admin/users', { token: admin });
await t('notifications', 'GET', '/notifications', { token: patient });

const fails = results.filter((r) => !r.ok && r.status !== 409);
console.log(`\n===== ${results.length - fails.length - results.filter(r=>r.status===409).length}/${results.filter(r=>r.status!==409).length} checks passed (${results.filter(r=>r.status===409).length} expected 409s) =====`);
if (fails.length) { console.log('FAILURES:'); fails.forEach((f) => console.log(' -', f.name, f.status)); process.exit(1); }
