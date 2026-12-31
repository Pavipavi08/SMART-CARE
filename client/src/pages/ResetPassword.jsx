import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { ErrorBox } from '../components/ui';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const nav = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError('Passwords do not match'); return; }
    setBusy(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      setSuccess(true);
      setTimeout(() => nav('/login'), 2000);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="card">
          <h1 className="text-2xl font-extrabold text-brand-dark text-center">Reset Password</h1>
          {!token && <ErrorBox error="Missing reset token. Request a new reset link." />}
          {success ? (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-sm mt-4">
              Password updated! Redirecting to login…
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4 mt-6">
              <ErrorBox error={error} />
              <div className="float-field">
                <input className="input" id="reset-password" type="password" required minLength={8} placeholder=" " value={password} onChange={(e) => setPassword(e.target.value)} />
                <label className="float-label" htmlFor="reset-password">New Password (min 8 chars)</label>
              </div>
              <div className="float-field">
                <input className="input" id="reset-confirm" type="password" required placeholder=" " value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                <label className="float-label" htmlFor="reset-confirm">Confirm Password</label>
              </div>
              <button className="btn-primary w-full" disabled={busy || !token}>{busy ? 'Updating…' : 'Update Password'}</button>
              <p className="text-sm text-center"><Link to="/login" className="text-brand-blue font-semibold">Back to Login</Link></p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
