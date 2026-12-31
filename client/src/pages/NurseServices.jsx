import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox, EmptyState, StatusBadge } from '../components/ui';

export default function NurseServices() {
  const { user } = useAuth();
  const [nurses, setNurses] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [form, setForm] = useState({ nurse_id: '', booking_date: '', start_time: '09:00', service_type: 'injection', booking_type: 'hospital', address: '', prescription_url: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setNurses(await api.get('/nurse/nurses'));
      if (user) setBookings(await api.get('/nurse/bookings'));
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const book = async (e) => {
    e.preventDefault(); setError(''); setSuccess('');
    if (!user) { window.location.href = '/login'; return; }
    try {
      await api.post('/nurse/bookings', form);
      setSuccess('Nurse booking submitted! The nurse will accept or reject your request.');
      setForm({ ...form, booking_date: '', address: '', prescription_url: '' });
      load();
    } catch (err) { setError(err.message); }
  };

  const updateStatus = async (id, status) => {
    try { await api.put(`/nurse/bookings/${id}`, { status }); load(); } catch (e) { setError(e.message); }
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <h1 className="section-title">Nurse Services</h1>
      <p className="text-slate-500 mt-1">Book qualified nurses for injections and care services. All services require medical authorization.</p>

      <div className="grid lg:grid-cols-2 gap-6 mt-8">
        <div className="card">
          <h2 className="font-bold text-brand-dark mb-4">Book a Nurse</h2>
          <ErrorBox error={error} />
          {success && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl px-4 py-3 text-sm mb-4">{success}</div>}
          <form onSubmit={book} className="space-y-4">
            <div className="float-field">
              <select className="input" id="nurse-select" required placeholder=" " value={form.nurse_id} onChange={(e) => setForm({ ...form, nurse_id: e.target.value })}>
                <option value="">Select nurse</option>
                {nurses.map((n) => <option key={n.nurse_id} value={n.nurse_id}>{n.full_name} — {n.specialization} ({n.experience_years} yrs)</option>)}
              </select>
              <label className="float-label" htmlFor="nurse-select">Nurse</label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="float-field">
                <input className="input" id="nurse-date" type="date" required min={today} placeholder=" " value={form.booking_date} onChange={(e) => setForm({ ...form, booking_date: e.target.value })} />
                <label className="float-label" htmlFor="nurse-date">Date *</label>
              </div>
              <div className="float-field">
                <input className="input" id="nurse-time" type="time" required placeholder=" " value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
                <label className="float-label" htmlFor="nurse-time">Time *</label>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="float-field">
                <select className="input" id="nurse-service" placeholder=" " value={form.service_type} onChange={(e) => setForm({ ...form, service_type: e.target.value })}>
                  <option value="injection">Injection</option>
                  <option value="vaccination">Vaccination</option>
                  <option value="iv_drip">IV Drip</option>
                  <option value="wound_care">Wound Care</option>
                  <option value="other">Other</option>
                </select>
                <label className="float-label" htmlFor="nurse-service">Service</label>
              </div>
              <div className="float-field">
                <select className="input" id="nurse-vtype" placeholder=" " value={form.booking_type} onChange={(e) => setForm({ ...form, booking_type: e.target.value })}>
                  <option value="hospital">Hospital Visit</option>
                  <option value="home">Home Visit</option>
                </select>
                <label className="float-label" htmlFor="nurse-vtype">Visit Type</label>
              </div>
            </div>
            {form.booking_type === 'home' && (
              <div className="float-field">
                <textarea className="input" id="nurse-address" rows={2} placeholder=" " value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                <label className="float-label" htmlFor="nurse-address">Home Address</label>
              </div>
            )}
            <div className="float-field">
              <input className="input" id="nurse-rx" placeholder=" " value={form.prescription_url} onChange={(e) => setForm({ ...form, prescription_url: e.target.value })} />
              <label className="float-label" htmlFor="nurse-rx">Prescription URL (optional)</label>
            </div>
            <button className="btn-primary w-full">Submit Booking Request</button>
          </form>
        </div>

        <div>
          <h2 className="font-bold text-brand-dark mb-4">{user?.role === 'nurse' ? 'My Bookings' : 'My Nurse Bookings'}</h2>
          {loading ? <Spinner /> : bookings.length === 0 ? <EmptyState text="No nurse bookings yet." /> : (
            <div className="space-y-3">
              {bookings.map((b) => (
                <div key={b.id} className="card">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-semibold text-brand-dark">{b.service_type} — {b.booking_type === 'home' ? 'Home Visit' : 'Hospital'}</h3>
                      <p className="text-sm text-slate-500">{b.booking_date} at {b.start_time}</p>
                      <p className="text-xs text-slate-500 mt-1">Nurse: {b.nurse_name} • Patient: {b.patient_name}</p>
                      {b.prescription_url && <a href={b.prescription_url} target="_blank" rel="noreferrer" className="text-xs text-brand-blue underline">View prescription</a>}
                    </div>
                    <StatusBadge status={b.status} />
                  </div>
                  <div className="flex gap-2 mt-3">
                    {user?.role === 'nurse' && ['pending'].includes(b.status) && (
                      <>
                        <button onClick={() => updateStatus(b.id, 'accepted')} className="btn-teal text-xs px-3">Accept</button>
                        <button onClick={() => updateStatus(b.id, 'rejected')} className="btn-danger text-xs px-3">Reject</button>
                      </>
                    )}
                    {user?.role === 'nurse' && ['accepted'].includes(b.status) && (
                      <button onClick={() => updateStatus(b.id, 'completed')} className="btn-primary text-xs px-3">Mark Completed</button>
                    )}
                    {user?.role === 'patient' && ['pending','accepted'].includes(b.status) && (
                      <button onClick={() => updateStatus(b.id, 'cancelled')} className="btn-ghost text-xs px-3 text-red-600">Cancel</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
