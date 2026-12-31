import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox, EmptyState, StatusBadge } from '../components/ui';

export default function DoctorDashboard() {
  const { user } = useAuth();
  const [dash, setDash] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [doctorId, setDoctorId] = useState(null);
  const [queue, setQueue] = useState([]);
  const [consults, setConsults] = useState([]);
  const [rxForm, setRxForm] = useState({ patient_id: '', diagnosis: '', notes: '', medicines: '' });
  const [avail, setAvail] = useState([]);
  const [availForm, setAvailForm] = useState({ day_of_week: 1, start_time: '09:00', end_time: '13:00', slot_duration_min: 30 });
  const [noteDrafts, setNoteDrafts] = useState({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [tab, setTab] = useState('schedule');
  const today = new Date().toISOString().slice(0, 10);

  const load = async () => {
    try {
      const [d, appts, me, vc] = await Promise.all([
        api.get('/auth/dashboard').catch(() => ({})),
        api.get('/appointments').catch(() => []),
        api.get('/doctors').catch(() => []),
        api.get('/consultations').catch(() => []),
      ]);
      setDash(d); setAppointments(appts); setConsults(vc);
      const mine = me.find((doc) => doc.full_name === user?.full_name) || me[0];
      const did = mine?.doctor_id || mine?.id;
      setDoctorId(did);
      if (did) {
        const [q, av] = await Promise.all([
          api.get(`/queue/doctor/${did}?date=${today}`).catch(() => ({ queue: [] })),
          api.get(`/doctors/${did}/availability`).catch(() => []),
        ]);
        setQueue(q.queue || []); setAvail(av.filter((a) => a.is_active));
      }
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  const act = async (fn, msg) => {
    try { await fn(); if (msg) setSuccess(msg); load(); } catch (e) { setError(e.message); }
  };

  const queueAction = (qid, action) => act(() => api.post(`/queue/${qid}/${action}`));
  const saveNote = (cid) => act(() => api.put(`/consultations/${cid}`, { notes: noteDrafts[cid] ?? '' }), 'Consultation note saved');
  const updateAppt = (id, status) => act(() => api.put(`/appointments/${id}`, { status }), `Appointment ${status}`);

  const saveAvailability = async (e) => {
    e.preventDefault(); setError('');
    try {
      await api.put(`/doctors/${doctorId}/availability`, {
        slots: [...avail, availForm],
      });
      setAvailForm({ day_of_week: 1, start_time: '09:00', end_time: '13:00', slot_duration_min: 30 });
      setSuccess('Availability updated'); load();
    } catch (err) { setError(err.message); }
  };
  const removeAvail = async (a) => {
    const remaining = avail.filter((x) => x.id !== a.id);
    try {
      await api.put(`/doctors/${doctorId}/availability`, { slots: remaining.map((x) => ({ day_of_week: x.day_of_week, start_time: x.start_time, end_time: x.end_time, slot_duration_min: x.slot_duration_min })) });
      load();
    } catch (e) { setError(e.message); }
  };

  const issueRx = async (e) => {
    e.preventDefault(); setError('');
    try {
      const medicines = rxForm.medicines.split('\n').filter(Boolean).map((line) => {
        const [name, dosage] = line.split('|').map((s) => s.trim());
        return { name, dosage };
      });
      await api.post('/prescriptions', { ...rxForm, medicines });
      setRxForm({ patient_id: '', diagnosis: '', notes: '', medicines: '' });
      setSuccess('Prescription issued');
    } catch (err) { setError(err.message); }
  };

  const todayAppts = appointments.filter((a) => a.appointment_date === today && a.status !== 'cancelled');
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-dark">Dr. {user?.full_name}</h1>
          <p className="text-sm text-slate-500">Doctor Dashboard • {todayAppts.length} appointments today</p>
        </div>
        <Link to={`/book?doctor=${doctorId}`} className="btn-outline">View Bookings</Link>
      </div>

      <ErrorBox error={error} />
      {success && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl px-4 py-3 text-sm mb-4">{success}</div>}

      <div className="flex gap-1 overflow-x-auto pb-2 mb-4 border-b border-slate-200">
        {[['schedule', "Today's Schedule"], ['queue', 'Live Queue'], ['availability', 'Availability'], ['consults', 'Video Consults'], ['prescribe', 'Prescribe']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-t-lg text-sm font-medium whitespace-nowrap ${tab === k ? 'bg-brand-blue text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{l}</button>
        ))}
      </div>

      {tab === 'schedule' && (
        <div className="space-y-3">
          {todayAppts.length === 0 ? <EmptyState text="No appointments today." /> : todayAppts.map((a) => (
            <div key={a.id} className="card flex flex-wrap items-center justify-between gap-3">
              <div>
                <b className="text-brand-dark">{a.patient_name}</b> • {a.patient_phone}
                <p className="text-sm text-slate-500">{a.start_time}–{a.end_time} • {a.type === 'video' ? '🎥 Video' : '🏥 In-person'} • {a.status}</p>
                <p className="text-xs text-slate-400 mt-0.5 font-mono">Patient ID: {a.patient_id}</p>
                {a.reason && <p className="text-xs text-slate-400 mt-1">Reason: {a.reason}</p>}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={a.status} />
                {['booked', 'confirmed'].includes(a.status) && (
                  <>
                    <button onClick={() => updateAppt(a.id, 'confirmed')} className="btn-teal text-xs px-3">Confirm</button>
                    <button onClick={() => updateAppt(a.id, 'completed')} className="btn-primary text-xs px-3">Complete</button>
                    <button onClick={() => updateAppt(a.id, 'no_show')} className="btn-ghost text-xs px-2">No-show</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'queue' && (
        <div className="card">
          <h3 className="font-bold text-brand-dark mb-3">Today's Waiting Queue</h3>
          {queue.length === 0 ? <EmptyState text="Queue is empty." /> : (
            <div className="space-y-2">
              {queue.map((q) => (
                <div key={q.id} className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 rounded-xl px-4 py-3">
                  <div>
                    <b>#{q.position} {q.patient_name}</b>
                    <p className="text-xs text-slate-500">Est. wait: {q.estimated_wait_min ?? '—'} min • Status: {q.status}</p>
                  </div>
                  <div className="flex gap-2">
                    {q.status === 'waiting' && <button onClick={() => queueAction(q.id, 'call')} className="btn-primary text-xs px-3">Call</button>}
                    {['waiting', 'called'].includes(q.status) && <button onClick={() => queueAction(q.id, 'start')} className="btn-teal text-xs px-3">Start Consult</button>}
                    {['called', 'in_consultation'].includes(q.status) && <button onClick={() => queueAction(q.id, 'complete')} className="btn-outline text-xs px-3">Complete</button>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'availability' && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="card">
            <h3 className="font-bold text-brand-dark mb-3">Current Availability</h3>
            {avail.length === 0 ? <EmptyState text="No availability set." /> : avail.map((a) => (
              <div key={a.id} className="flex justify-between items-center border border-slate-200 rounded-xl px-4 py-2.5 mb-2 text-sm">
                <span><b>{days[a.day_of_week]}</b> • {a.start_time}–{a.end_time} ({a.slot_duration_min}min)</span>
                <button onClick={() => removeAvail(a)} className="text-red-600 text-xs font-semibold">Remove</button>
              </div>
            ))}
          </div>
          <form onSubmit={saveAvailability} className="card">
            <h3 className="font-bold text-brand-dark mb-3">Add Availability</h3>
            <div className="space-y-3">
              <div className="float-field">
                <select className="input" id="avail-day" placeholder=" " value={availForm.day_of_week} onChange={(e) => setAvailForm({ ...availForm, day_of_week: Number(e.target.value) })}>
                  {days.map((d, i) => <option key={d} value={i}>{d}</option>)}
                </select>
                <label className="float-label" htmlFor="avail-day">Day</label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="float-field"><input className="input" id="avail-from" type="time" placeholder=" " value={availForm.start_time} onChange={(e) => setAvailForm({ ...availForm, start_time: e.target.value })} /><label className="float-label" htmlFor="avail-from">From</label></div>
                <div className="float-field"><input className="input" id="avail-to" type="time" placeholder=" " value={availForm.end_time} onChange={(e) => setAvailForm({ ...availForm, end_time: e.target.value })} /><label className="float-label" htmlFor="avail-to">To</label></div>
                <div className="float-field"><input className="input" id="avail-slot" type="number" placeholder=" " value={availForm.slot_duration_min} onChange={(e) => setAvailForm({ ...availForm, slot_duration_min: Number(e.target.value) })} /><label className="float-label" htmlFor="avail-slot">Slot (min)</label></div>
              </div>
              <button className="btn-primary w-full">Add Slot</button>
            </div>
          </form>
        </div>
      )}

      {tab === 'consults' && (
        <div className="space-y-3">
          {consults.length === 0 ? <EmptyState text="No video consultations." /> : consults.map((c) => (
            <div key={c.id} className="card">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <b>{c.patient_name}</b>
                  <p className="text-sm text-slate-500">{new Date(c.scheduled_at).toLocaleString()} • Room: {c.room_id}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={c.status} />
                  {['scheduled','active'].includes(c.status) && (
                    <>
                      <button onClick={async () => { await api.put(`/consultations/${c.id}`, { status: 'active' }); window.open(`/consult/${c.id}`, '_blank'); }} className="btn-teal text-xs px-3">Join</button>
                      {c.status === 'active' && <button onClick={() => act(() => api.put(`/consultations/${c.id}`, { status: 'completed' }))} className="btn-outline text-xs px-3">End</button>}
                    </>
                  )}
                </div>
              </div>
              <div className="mt-3">
                <label className="label text-xs">Consultation Notes</label>
                <textarea className="input !py-2 text-sm" rows={2} value={noteDrafts[c.id] ?? c.notes ?? ''}
                  onChange={(e) => setNoteDrafts((d) => ({ ...d, [c.id]: e.target.value }))}
                  placeholder="Symptoms observed, advice given, follow-up…" />
                <button onClick={() => saveNote(c.id)} className="btn-outline text-xs px-3 mt-2">Save Note</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'prescribe' && (
        <form onSubmit={issueRx} className="card max-w-2xl">
          <h3 className="font-bold text-brand-dark mb-4">Issue Digital Prescription</h3>
          <div className="space-y-4">
            <div>
              {(() => {
                const seen = new Map();
                [...appointments].sort((a, b) => b.appointment_date.localeCompare(a.appointment_date))
                  .forEach((a) => { if (!seen.has(a.patient_id)) seen.set(a.patient_id, a); });
                const patients = [...seen.values()];
                return patients.length ? (
                  <div className="float-field">
                    <select className="input" id="rx-patient" required placeholder=" " value={rxForm.patient_id} onChange={(e) => setRxForm({ ...rxForm, patient_id: e.target.value })}>
                      <option value="">Select patient…</option>
                      {patients.map((a) => (
                        <option key={a.patient_id} value={a.patient_id}>
                          {a.patient_name} — {a.specialization || ''} {a.appointment_date} {a.patient_id.slice(0, 8)}…
                        </option>
                      ))}
                    </select>
                    <label className="float-label" htmlFor="rx-patient">Patient</label>
                  </div>
                ) : (
                  <div className="float-field">
                    <input className="input" id="rx-patient-uuid" required placeholder=" " value={rxForm.patient_id} onChange={(e) => setRxForm({ ...rxForm, patient_id: e.target.value })} />
                    <label className="float-label" htmlFor="rx-patient-uuid">Patient UUID</label>
                  </div>
                );
              })()}
              <p className="text-xs text-slate-400 mt-1">Patient IDs are also shown on each appointment in Today's Schedule.</p>
            </div>
            <div className="float-field">
              <input className="input" id="rx-diagnosis" placeholder=" " value={rxForm.diagnosis} onChange={(e) => setRxForm({ ...rxForm, diagnosis: e.target.value })} />
              <label className="float-label" htmlFor="rx-diagnosis">Diagnosis</label>
            </div>
            <div className="float-field">
              <textarea className="input" id="rx-medicines" rows={4} placeholder=" " value={rxForm.medicines} onChange={(e) => setRxForm({ ...rxForm, medicines: e.target.value })} />
              <label className="float-label" htmlFor="rx-medicines">Medicines (one per line: Name | dosage)</label>
            </div>
            <div className="float-field">
              <textarea className="input" id="rx-notes" rows={2} placeholder=" " value={rxForm.notes} onChange={(e) => setRxForm({ ...rxForm, notes: e.target.value })} />
              <label className="float-label" htmlFor="rx-notes">Notes</label>
            </div>
            <button className="btn-primary w-full">Issue Prescription</button>
          </div>
        </form>
      )}
    </div>
  );
}
