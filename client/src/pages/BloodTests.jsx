import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox, EmptyState, StatusBadge } from '../components/ui';

export default function BloodTests() {
  const { user } = useAuth();
  const [tests, setTests] = useState([]);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState([]);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [bookings, setBookings] = useState([]);
  const [success, setSuccess] = useState(null);
  const [consent, setConsent] = useState(false);

  const loadTests = async () => {
    setLoading(true);
    try { setTests(await api.get(`/lab/tests${q ? `?q=${encodeURIComponent(q)}` : ''}`)); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  const loadBookings = async () => {
    if (user?.role === 'patient') {
      try { setBookings(await api.get('/lab/bookings')); } catch {}
    }
  };

  useEffect(() => { loadTests(); loadBookings(); }, []);

  const toggle = (t) => setSelected((s) => s.includes(t.id) ? s.filter((x) => x !== t.id) : [...s, t.id]);
  const total = tests.filter((t) => selected.includes(t.id)).reduce((s, t) => s + Number(t.price), 0);

  const book = async (e) => {
    e.preventDefault();
    setError('');
    if (!user) { window.location.href = '/login'; return; }
    if (!selected.length || !date || !time) { setError('Select tests, date and time'); return; }
    setBusy(true);
    try {
      const b = await api.post('/lab/bookings', {
        test_ids: selected, booking_date: date, booking_time: time,
        report_shared_consent: consent,
      });
      setSuccess(b);
      setSelected([]); loadBookings();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <h1 className="section-title">Blood Test Booking</h1>
      <p className="text-slate-500 mt-1">Select tests, choose a slot, and get verified reports via WhatsApp.</p>

      {success && (
        <div className="card mt-6 bg-emerald-50 border-emerald-200">
          <h3 className="font-bold text-emerald-800">Booking Confirmed — {success.booking_id}</h3>
          <p className="text-sm text-emerald-700 mt-1">Total: ₹{success.total_amount} • {success.booking_date} at {success.booking_time} • {success.lab_location}</p>
          <p className="text-xs text-emerald-600 mt-2">A WhatsApp confirmation has been sent to your registered number.</p>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6 mt-8">
        {/* Test catalog */}
        <div className="lg:col-span-2">
          <div className="flex gap-2 mb-4">
            <div className="float-field flex-1">
              <input className="input" id="lab-search" placeholder=" " value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && loadTests()} />
              <label className="float-label" htmlFor="lab-search">Search tests (e.g. CBC, thyroid)…</label>
            </div>
            <button onClick={loadTests} className="btn-outline">Search</button>
          </div>
          {loading ? <Spinner /> : (
            <div className="space-y-3">
              {tests.map((t) => (
                <label key={t.id} className={`card flex items-start gap-3 cursor-pointer transition ${selected.includes(t.id) ? 'ring-2 ring-brand-blue border-brand-blue' : 'hover:shadow'}`}>
                  <input type="checkbox" checked={selected.includes(t.id)} onChange={() => toggle(t)} className="w-5 h-5 mt-1 accent-brand-blue" />
                  <div className="flex-1">
                    <div className="flex justify-between items-start">
                      <h3 className="font-semibold text-brand-dark">{t.name}</h3>
                      <span className="font-bold text-brand-blue">₹{t.price}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{t.description}</p>
                    {t.preparation_instructions && <p className="text-xs text-amber-700 mt-1">⚠ Prep: {t.preparation_instructions}</p>}
                    <span className="badge bg-slate-100 text-slate-600 mt-2">{t.category}</span>
                  </div>
                </label>
              ))}
              {tests.length === 0 && <EmptyState text="No tests found." />}
            </div>
          )}
        </div>

        {/* Booking form + my bookings */}
        <div className="space-y-6">
          <form onSubmit={book} className="card sticky top-24">
            <h3 className="font-bold text-brand-dark mb-3">Your Selection</h3>
            <p className="text-sm text-slate-600 mb-3">{selected.length} test(s) — <b>₹{total}</b></p>
            <div className="space-y-3">
              <div className="float-field">
                <input className="input" id="lab-date" type="date" required min={today} placeholder=" " value={date} onChange={(e) => setDate(e.target.value)} />
                <label className="float-label" htmlFor="lab-date">Date *</label>
              </div>
              <div className="float-field">
                <input className="input" id="lab-time" type="time" required placeholder=" " value={time} onChange={(e) => setTime(e.target.value)} />
                <label className="float-label" htmlFor="lab-time">Time *</label>
              </div>
              <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="w-4 h-4 mt-0.5 accent-brand-blue" />
                I consent to sharing my lab report with doctors for online consultation.
              </label>
              <ErrorBox error={error} />
              <button className="btn-primary w-full" disabled={busy || !selected.length}>{busy ? 'Booking…' : 'Book Tests'}</button>
            </div>
          </form>

          {user?.role === 'patient' && bookings.length > 0 && (
            <div className="card">
              <h3 className="font-bold text-brand-dark mb-3">My Lab Bookings</h3>
              <div className="space-y-3">
                {bookings.slice(0, 5).map((b) => (
                  <div key={b.id} className="border border-slate-200 rounded-xl p-3 text-sm">
                    <div className="flex justify-between">
                      <b>{b.booking_id}</b>
                      <StatusBadge status={b.status} />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{b.booking_date} {b.booking_time} • {b.tests?.length || 0} test(s) • ₹{b.total_amount}</p>
                    <p className="text-xs mt-1">WhatsApp: <StatusBadge status={b.whatsapp?.status || 'queued'} /></p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
