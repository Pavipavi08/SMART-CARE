import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, dashboardPath } from '../context/AuthContext';
import { ErrorBox } from '../components/ui';

const ROLES = [
  ['patient', 'Patient', 'Book appointments, tests & consultations'],
  ['doctor', 'Doctor', 'Manage schedules & patient care'],
  ['nurse', 'Nurse', 'Injection & care services'],
  ['lab_technician', 'Lab Technician', 'Sample collection & reports'],
  ['blood_donor', 'Blood Donor', 'Donate & earn rewards'],
  ['admin', 'Administrator', 'Hospital management & analytics'],
];

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({
    full_name: '', email: '', password: '', phone: '', role: 'patient',
    gender: '', specialization: '', blood_group: '', department: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const payload = { ...form, consultation_fee: form.role === 'doctor' ? 500 : undefined };
      const user = await register(payload);
      nav(dashboardPath(user.role));
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl">
        <div className="card">
          <h1 className="text-2xl font-extrabold text-brand-dark text-center">Create Account</h1>
          <p className="text-sm text-slate-500 text-center mt-1 mb-6">Choose your role to get started</p>
          <ErrorBox error={error} />

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-6">
            {ROLES.map(([value, label, desc]) => (
              <button key={value} type="button" onClick={() => set('role', value)}
                className={`rounded-xl border-2 p-3 text-left transition ${form.role === value ? 'border-brand-blue bg-brand-light' : 'border-slate-200 hover:border-slate-300'}`}>
                <div className="font-semibold text-sm text-brand-dark">{label}</div>
                <div className="text-xs text-slate-500 mt-0.5">{desc}</div>
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="grid sm:grid-cols-2 gap-4">
            <div className="float-field">
              <input className="input" id="reg-name" required placeholder=" " value={form.full_name} onChange={(e) => set('full_name', e.target.value)} />
              <label className="float-label" htmlFor="reg-name">Full Name *</label>
            </div>
            <div className="float-field">
              <input className="input" id="reg-email" type="email" required placeholder=" " value={form.email} onChange={(e) => set('email', e.target.value)} />
              <label className="float-label" htmlFor="reg-email">Email *</label>
            </div>
            <div className="float-field">
              <input className="input" id="reg-password" type="password" required minLength={8} placeholder=" " value={form.password} onChange={(e) => set('password', e.target.value)} />
              <label className="float-label" htmlFor="reg-password">Password * (min 8 chars)</label>
            </div>
            <div className="float-field">
              <input className="input" id="reg-phone" placeholder=" " value={form.phone} onChange={(e) => set('phone', e.target.value)} />
              <label className="float-label" htmlFor="reg-phone">Phone / WhatsApp</label>
            </div>
            <div className="float-field">
              <select className="input" id="reg-gender" placeholder=" " value={form.gender} onChange={(e) => set('gender', e.target.value)}>
                <option value="">Select</option><option>Male</option><option>Female</option><option>Other</option>
              </select>
              <label className="float-label" htmlFor="reg-gender">Gender</label>
            </div>
            {(form.role === 'patient' || form.role === 'blood_donor') && (
              <div className="float-field">
                <select className="input" id="reg-blood" required={form.role === 'blood_donor'} placeholder=" " value={form.blood_group} onChange={(e) => set('blood_group', e.target.value)}>
                  <option value="">Select</option>
                  {['A+','A-','B+','B-','O+','O-','AB+','AB-'].map((g) => <option key={g}>{g}</option>)}
                </select>
                <label className="float-label" htmlFor="reg-blood">Blood Group {form.role === 'blood_donor' ? '*' : ''}</label>
              </div>
            )}
            {form.role === 'doctor' && (
              <>
                <div className="float-field">
                  <input className="input" id="reg-spec" required placeholder=" " value={form.specialization} onChange={(e) => set('specialization', e.target.value)} />
                  <label className="float-label" htmlFor="reg-spec">Specialization *</label>
                </div>
                <div className="float-field">
                  <input className="input" id="reg-dept" placeholder=" " value={form.department} onChange={(e) => set('department', e.target.value)} />
                  <label className="float-label" htmlFor="reg-dept">Department</label>
                </div>
              </>
            )}
            {(form.role === 'nurse' || form.role === 'lab_technician') && (
              <div className="float-field">
                <input className="input" id="reg-license" placeholder=" " value={form.license_number || ''} onChange={(e) => set('license_number', e.target.value)} />
                <label className="float-label" htmlFor="reg-license">License Number</label>
              </div>
            )}
            <div className="sm:col-span-2">
              <button className="btn-primary w-full" disabled={busy}>{busy ? 'Creating account…' : 'Register'}</button>
            </div>
          </form>
          <p className="text-sm text-center text-slate-500 mt-4">
            Already have an account? <Link to="/login" className="text-brand-blue font-semibold">Login</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
