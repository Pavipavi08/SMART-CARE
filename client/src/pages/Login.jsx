import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, dashboardPath } from '../context/AuthContext';
import { ErrorBox } from '../components/ui';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const user = await login(form.email, form.password);
      nav(dashboardPath(user.role));
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="card">
          <h1 className="text-2xl font-extrabold text-brand-dark text-center">Welcome Back</h1>
          <p className="text-sm text-slate-500 text-center mt-1 mb-6">Login to your SMARTCARE account</p>
          <ErrorBox error={error} />
          <form onSubmit={submit} className="space-y-4 mt-4">
            <div className="float-field">
              <input className="input" id="login-email" type="email" required placeholder=" " value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <label className="float-label" htmlFor="login-email">Email</label>
            </div>
            <div className="float-field">
              <input className="input" id="login-password" type="password" required placeholder=" " value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <label className="float-label" htmlFor="login-password">Password</label>
              <div className="text-right mt-1">
                <Link to="/forgot-password" className="text-xs text-brand-blue font-semibold hover:underline">Forgot password?</Link>
              </div>
            </div>
            <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Login'}</button>
          </form>
          <p className="text-sm text-center text-slate-500 mt-4">
            No account? <Link to="/register" className="text-brand-blue font-semibold">Register</Link>
          </p>
          <div className="mt-6 border-t border-slate-200 pt-4">
            <p className="text-xs font-semibold text-slate-500 mb-2">Demo accounts</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[['patient@smartcare.com','Patient'],['dr.patel@smartcare.com','Doctor'],['nurse.meera@smartcare.com','Nurse'],['lab.tech@smartcare.com','Lab Tech'],['admin@smartcare.com','Admin'],['donor@smartcare.com','Donor']].map(([e, r]) => (
                <button key={e} type="button" onClick={() => { setForm({ email: e, password: r === 'Patient' ? 'Patient@123' : r === 'Doctor' ? 'Doc@123' : r === 'Nurse' ? 'Nurse@123' : r === 'Lab Tech' ? 'Lab@123' : r === 'Admin' ? 'Admin@123' : 'Donor@123' }); }}
                  className="text-left px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-brand-light text-slate-600">
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
