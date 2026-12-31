import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox, EmptyState, StatusBadge } from '../components/ui';

export default function Emergency() {
  const { user } = useAuth();
  const [contacts, setContacts] = useState([]);
  const [reports, setReports] = useState([]);
  const [form, setForm] = useState({
    location: '', incident_date: new Date().toISOString().slice(0, 10), incident_time: '',
    description: '', patient_name: '', patient_phone: '', injuries: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    try { setContacts(await fetch('/api/public/accidents/contacts').then(r => r.json())); } catch {}
    if (user) {
      try { setReports(await api.get('/accidents/mine')); } catch {}
    }
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault(); setError(''); setSuccess(null);
    if (!form.incident_time) { setError('Incident time is required'); return; }
    setLoading(true);
    try {
      // Public endpoint — works without login
      const res = await fetch('/api/public/accidents', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSuccess(data);
      setForm({ ...form, location: '', description: '', patient_name: '', patient_phone: '', injuries: '' });
      load();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="bg-red-600 text-white rounded-2xl p-6 md:p-8 mb-8">
        <h1 className="text-2xl md:text-3xl font-extrabold">🚨 Emergency Accident Reporting</h1>
        <p className="mt-2 text-red-100 text-sm md:text-base">
          Report road accidents and emergencies to alert hospital staff. <b>This is separate from appointment booking.</b>
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          {contacts.map((c) => (
            <a key={c.service} href={`tel:${c.number}`} className="bg-white/15 hover:bg-white/25 rounded-xl px-4 py-2.5 font-bold">
              {c.service}: {c.number}
            </a>
          ))}
        </div>
        <p className="mt-3 text-xs text-red-200">⚠ Submitting a report does NOT dispatch an ambulance or guarantee emergency assistance. Call 108 for immediate help.</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={submit} className="card">
          <h2 className="font-bold text-brand-dark mb-4">Report an Accident / Emergency</h2>
          <ErrorBox error={error} />
          {success && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-4 text-sm mb-4">
              <b>Report submitted: {success.report_id}</b>
              <p className="mt-1">{success.disclaimer}</p>
            </div>
          )}
          <div className="space-y-4">
            <div className="float-field">
              <input className="input" id="em-location" required placeholder=" " value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
              <label className="float-label" htmlFor="em-location">Location *</label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="float-field">
                <input className="input" id="em-date" type="date" required placeholder=" " value={form.incident_date} onChange={(e) => setForm({ ...form, incident_date: e.target.value })} />
                <label className="float-label" htmlFor="em-date">Date *</label>
              </div>
              <div className="float-field">
                <input className="input" id="em-time" type="time" required placeholder=" " value={form.incident_time} onChange={(e) => setForm({ ...form, incident_time: e.target.value })} />
                <label className="float-label" htmlFor="em-time">Time *</label>
              </div>
            </div>
            <div className="float-field">
              <textarea className="input" id="em-description" rows={3} placeholder=" " value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              <label className="float-label" htmlFor="em-description">Description</label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="float-field">
                <input className="input" id="em-pname" placeholder=" " value={form.patient_name} onChange={(e) => setForm({ ...form, patient_name: e.target.value })} />
                <label className="float-label" htmlFor="em-pname">Patient Name (if known)</label>
              </div>
              <div className="float-field">
                <input className="input" id="em-pphone" placeholder=" " value={form.patient_phone} onChange={(e) => setForm({ ...form, patient_phone: e.target.value })} />
                <label className="float-label" htmlFor="em-pphone">Patient Phone</label>
              </div>
            </div>
            <div className="float-field">
              <input className="input" id="em-injuries" placeholder=" " value={form.injuries} onChange={(e) => setForm({ ...form, injuries: e.target.value })} />
              <label className="float-label" htmlFor="em-injuries">Injuries (if known)</label>
            </div>
            <button className="btn-danger w-full" disabled={loading}>{loading ? 'Submitting…' : 'Submit Emergency Report'}</button>
          </div>
        </form>

        <div>
          <h2 className="font-bold text-brand-dark mb-4">{user ? 'My Reports' : 'Recent Reports'}</h2>
          {!user ? <p className="text-sm text-slate-500 bg-slate-50 rounded-xl p-4">Login to track your accident reports and receive status updates.</p> :
           reports.length === 0 ? <EmptyState text="No reports submitted yet." /> : (
            <div className="space-y-3">
              {reports.map((r) => (
                <div key={r.id} className="card">
                  <div className="flex justify-between items-start">
                    <div>
                      <b className="text-brand-dark">{r.report_id}</b>
                      <p className="text-sm text-slate-600 mt-1">{r.location}</p>
                      <p className="text-xs text-slate-500">{r.incident_date} at {r.incident_time}</p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                  {r.description && <p className="text-sm text-slate-600 mt-2">{r.description}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
