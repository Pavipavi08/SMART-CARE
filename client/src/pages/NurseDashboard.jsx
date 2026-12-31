import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox, EmptyState, StatusBadge } from '../components/ui';

export default function NurseDashboard() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  const load = async () => {
    try { setBookings(await api.get('/nurse/bookings')); } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  const act = async (id, status, nurse_notes) => {
    try { await api.put(`/nurse/bookings/${id}`, { status, nurse_notes }); load(); } catch (e) { setError(e.message); }
  };

  const mine = bookings; // backend already filters by nurse_id
  const filtered = filter === 'all' ? mine : mine.filter((b) => b.status === filter);
  const groups = { pending: [], accepted: [], today: [], history: [] };
  const today = new Date().toISOString().slice(0, 10);
  for (const b of filtered) {
    if (b.status === 'pending') groups.pending.push(b);
    else if (b.status === 'accepted') groups.accepted.push(b);
    else if (b.booking_date === today) groups.today.push(b);
    else groups.history.push(b);
  }

  const renderCard = (b) => (
    <div key={b.id} className="card">
      <div className="flex flex-wrap justify-between items-start gap-2">
        <div>
          <b className="text-brand-dark">{b.service_type}</b> — {b.booking_type === 'home' ? '🏠 Home Visit' : '🏥 Hospital'}
          <p className="text-sm text-slate-500">{b.booking_date} at {b.start_time}–{b.end_time}</p>
          <p className="text-xs text-slate-500 mt-1">Patient: {b.patient_name} • {b.patient_phone}</p>
          {b.address && <p className="text-xs text-slate-500">Address: {b.address}</p>}
          {b.prescription_url && <a href={b.prescription_url} target="_blank" rel="noreferrer" className="text-xs text-brand-blue underline">View prescription</a>}
        </div>
        <StatusBadge status={b.status} />
      </div>
      <div className="flex gap-2 mt-3 flex-wrap">
        {b.status === 'pending' && (
          <>
            <button onClick={() => act(b.id, 'accepted')} className="btn-teal text-xs px-3">Accept</button>
            <button onClick={() => act(b.id, 'rejected')} className="btn-danger text-xs px-3">Reject</button>
          </>
        )}
        {b.status === 'accepted' && <button onClick={() => act(b.id, 'completed')} className="btn-primary text-xs px-3">Mark Completed</button>}
        {['accepted','pending'].includes(b.status) && (
          <button onClick={() => { const n = prompt('Nurse notes:'); if (n !== null) act(b.id, b.status, n); }} className="btn-ghost text-xs px-3">Add Notes</button>
        )}
      </div>
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-extrabold text-brand-dark">Nurse Dashboard</h1>
      <p className="text-sm text-slate-500 mb-6">{user?.full_name} • Manage injection & care service bookings</p>
      <ErrorBox error={error} />

      <div className="flex gap-2 mb-6 flex-wrap">
        {[['all','All'],['pending','Pending'],['accepted','Accepted'],['completed','Completed'],['rejected','Rejected']].map(([k,l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`px-3.5 py-2 rounded-full text-sm font-medium ${filter===k?'bg-brand-blue text-white':'bg-slate-100 text-slate-600'}`}>{l}</button>
        ))}
      </div>

      {bookings.length === 0 ? <EmptyState text="No bookings assigned yet." /> : (
        <div className="space-y-8">
          {groups.pending.length > 0 && <section><h2 className="font-bold text-amber-700 mb-3">Pending Requests ({groups.pending.length})</h2><div className="space-y-3">{groups.pending.map(renderCard)}</div></section>}
          {groups.accepted.length > 0 && <section><h2 className="font-bold text-brand-blue mb-3">Accepted — Upcoming ({groups.accepted.length})</h2><div className="space-y-3">{groups.accepted.map(renderCard)}</div></section>}
          {groups.today.length > 0 && <section><h2 className="font-bold text-brand-dark mb-3">Today's Services ({groups.today.length})</h2><div className="space-y-3">{groups.today.map(renderCard)}</div></section>}
          {groups.history.length > 0 && <section><h2 className="font-bold text-slate-500 mb-3">History ({groups.history.length})</h2><div className="space-y-3">{groups.history.map(renderCard)}</div></section>}
        </div>
      )}
    </div>
  );
}
