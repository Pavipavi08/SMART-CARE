import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { ErrorBox } from '../components/ui';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setResult(res);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="card">
          <h1 className="text-2xl font-extrabold text-brand-dark text-center">Forgot Password?</h1>
          <p className="text-sm text-slate-500 text-center mt-1 mb-6">Enter your account email and we'll generate a password reset link.</p>
          <ErrorBox error={error} />

          {result ? (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-sm">{result.message}</div>
              {result.dev_reset_link && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <p className="text-xs font-semibold text-amber-800 mb-2">DEV MODE — reset link (normally sent via email/WhatsApp):</p>
                  <Link to={result.dev_reset_link.replace(/^https?:\/\/[^/]+/, '')} className="text-sm text-brand-blue underline break-all">{result.dev_reset_link}</Link>
                </div>
              )}
              <Link to="/login" className="btn-outline w-full text-center">Back to Login</Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="float-field">
                <input className="input" id="forgot-email" type="email" required placeholder=" " value={email} onChange={(e) => setEmail(e.target.value)} />
                <label className="float-label" htmlFor="forgot-email">Email</label>
              </div>
              <button className="btn-primary w-full" disabled={busy}>{busy ? 'Generating…' : 'Send Reset Link'}</button>
              <p className="text-sm text-center"><Link to="/login" className="text-brand-blue font-semibold">Back to Login</Link></p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
