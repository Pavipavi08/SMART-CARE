import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox, EmptyState, StatusBadge } from '../components/ui';

export default function PatientDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [queue, setQueue] = useState(null);
  const [wheelchairs, setWheelchairs] = useState([]);
  const [consults, setConsults] = useState([]);
  const [orders, setOrders] = useState([]);
  const [nurseBookings, setNurseBookings] = useState([]);
  const [labBookings, setLabBookings] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');

  const load = async () => {
    try {
      const [dash, appts, q, wc, vc, mo, nb, lb, rx, nt] = await Promise.all([
        api.get('/auth/dashboard').catch(() => ({})),
        api.get('/appointments').catch(() => []),
        api.get('/queue/mine').catch(() => null),
        api.get('/wheelchairs/mine').catch(() => []),
        api.get('/consultations').catch(() => []),
        api.get('/pharmacy/orders').catch(() => []),
        api.get('/nurse/bookings').catch(() => []),
        api.get('/lab/bookings').catch(() => []),
        api.get('/prescriptions').catch(() => []),
        api.get('/notifications').catch(() => []),
      ]);
      setData(dash); setAppointments(appts); setQueue(q); setWheelchairs(wc);
      setConsults(vc); setOrders(mo); setNurseBookings(nb); setLabBookings(lb);
      setPrescriptions(rx); setNotifications(nt);
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  const act = async (fn) => { try { await fn(); load(); } catch (e) { setError(e.message); } };
  const cancelAppt = (id) => act(() => api.put(`/appointments/${id}`, { status: 'cancelled' }));
  const checkin = (id) => act(() => api.post(`/queue/checkin/${id}`));
  const joinConsult = async (c) => {
    if (c.status === 'scheduled') await api.put(`/consultations/${c.id}`, { status: 'active' });
    window.open(`/consult/${c.id}`, '_blank');
  };

  const tabs = [
    ['overview', 'Overview'], ['appointments', 'Appointments'], ['lab', 'Lab Tests'],
    ['wheelchair', 'Wheelchair'], ['consults', 'Consultations'], ['orders', 'Orders'],
    ['nurse', 'Nurse'], ['records', 'Records'], ['notifications', 'Alerts'],
  ];

  const upcoming = appointments.filter((a) => a.status !== 'cancelled' && a.status !== 'completed' && new Date(a.appointment_date) >= new Date(new Date().toISOString().slice(0,10)));
  const past = appointments.filter((a) => !upcoming.includes(a) && a.status !== 'cancelled');
  const todayAppts = appointments.filter((a) => a.appointment_date === new Date().toISOString().slice(0,10) && a.status !== 'cancelled' && a.status !== 'completed');

  if (!data && error) return <div className="max-w-4xl mx-auto p-8"><ErrorBox error={error} /></div>;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-dark">Welcome, {user?.full_name}</h1>
          <p className="text-sm text-slate-500">Patient Dashboard • Blood group: {data?.blood_group || '—'}</p>
        </div>
        <div className="flex gap-2">
          <Link to="/book" className="btn-primary">+ Book Appointment</Link>
          <Link to="/blood-tests" className="btn-teal">Book Lab Test</Link>
        </div>
      </div>

      <ErrorBox error={error} />

      {/* AI wait prediction card */}
      {queue?.in_queue && (
        <div className="card mb-6 bg-gradient-to-r from-brand-blue/5 to-brand-teal/5 border-brand-blue/30">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-brand-dark">🕐 Live Queue Status</h3>
              <p className="text-sm text-slate-600">Position: <b className="text-brand-blue">#{queue.position}</b> in queue for {queue.doctor_name}</p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-extrabold text-brand-teal">{queue.prediction?.estimated_wait_min ?? queue.estimated_wait_min ?? '—'}<span className="text-sm font-normal text-slate-500"> min</span></div>
              <p className="text-xs text-slate-500">AI estimated wait (approx.)</p>
            </div>
          </div>
        </div>
      )}
      {todayAppts.length > 0 && !queue?.in_queue && (
        <div className="card mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-brand-dark">Today's Appointments</h3>
            <p className="text-sm text-slate-500">{todayAppts.length} appointment(s) today</p>
          </div>
          <button onClick={() => checkin(todayAppts[0].id)} className="btn-teal">Check In for Queue</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto pb-2 mb-4 border-b border-slate-200">
        {tabs.map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-t-lg text-sm font-medium whitespace-nowrap ${tab === k ? 'bg-brand-blue text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{l}</button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            ['📅', upcoming.length, 'Upcoming Appointments', '/book'],
            ['🧪', labBookings.filter((b) => b.status !== 'completed' && b.status !== 'cancelled').length, 'Active Lab Tests', '/blood-tests'],
            ['🩺', consults.filter((c) => c.status !== 'completed' && c.status !== 'cancelled').length, 'Video Consultations', '#consults'],
            ['💊', orders.filter((o) => !['delivered','cancelled'].includes(o.status)).length, 'Medicine Orders', '#orders'],
          ].map(([icon, n, label, to]) => (
            <Link key={label} to={to} className="card hover:shadow-md transition-shadow">
              <div className="text-2xl">{icon}</div>
              <div className="text-2xl font-extrabold text-brand-dark mt-1">{n}</div>
              <div className="text-xs text-slate-500">{label}</div>
            </Link>
          ))}
          <div className="sm:col-span-2 lg:col-span-4 card">
            <h3 className="font-bold text-brand-dark mb-2">Quick Actions</h3>
            <div className="flex flex-wrap gap-2">
              <Link to="/book" className="btn-outline text-sm">Book Doctor</Link>
              <Link to="/blood-tests" className="btn-outline text-sm">Book Lab Test</Link>
              <Link to="/pharmacy" className="btn-outline text-sm">Order Medicines</Link>
              <Link to="/nurse" className="btn-outline text-sm">Book Nurse</Link>
              <Link to="/donation" className="btn-outline text-sm">Blood Donation</Link>
              <Link to="/emergency" className="btn-danger text-sm">Emergency Report</Link>
            </div>
          </div>
          {notifications.filter((n) => !n.is_read).length > 0 && (
            <div className="sm:col-span-2 lg:col-span-4 card">
              <h3 className="font-bold text-brand-dark mb-2">🔔 Recent Notifications</h3>
              {notifications.filter((n) => !n.is_read).slice(0, 4).map((n) => (
                <p key={n.id} className="text-sm text-slate-600 py-1 border-b border-slate-100 last:border-0"><b>{n.title}:</b> {n.message}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'appointments' && (
        <div className="space-y-6">
          <div>
            <h3 className="font-bold text-brand-dark mb-3">Upcoming</h3>
            {upcoming.length === 0 ? <EmptyState text="No upcoming appointments." /> : upcoming.map((a) => (
              <div key={a.id} className="card mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <b className="text-brand-dark">{a.doctor_name}</b> — {a.specialization}
                  <p className="text-sm text-slate-500">{a.appointment_date} at {a.start_time} • {a.type === 'video' ? '🎥 Video' : '🏥 In-person'} • ₹{a.consultation_fee}</p>
                  {a.reason && <p className="text-xs text-slate-400 mt-1">Reason: {a.reason}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={a.status} />
                  {a.appointment_date === new Date().toISOString().slice(0,10) && a.status === 'booked' && (
                    <button onClick={() => checkin(a.id)} className="btn-teal text-xs px-3">Check In</button>
                  )}
                  <button onClick={() => cancelAppt(a.id)} className="btn-ghost text-xs text-red-600 px-2">Cancel</button>
                </div>
              </div>
            ))}
          </div>
          <div>
            <h3 className="font-bold text-brand-dark mb-3">Past</h3>
            {past.length === 0 ? <EmptyState text="No past appointments." /> : past.map((a) => (
              <div key={a.id} className="card mb-3 flex items-center justify-between">
                <div>
                  <b className="text-brand-dark">{a.doctor_name}</b>
                  <p className="text-sm text-slate-500">{a.appointment_date} at {a.start_time} • {a.type}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'lab' && (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-brand-dark">My Lab Tests</h3>
            <Link to="/blood-tests" className="btn-teal text-sm">+ New Booking</Link>
          </div>
          {labBookings.length === 0 ? <EmptyState text="No lab test bookings yet." /> : labBookings.map((b) => (
            <div key={b.id} className="card">
              <div className="flex flex-wrap justify-between items-start gap-2">
                <div>
                  <b className="text-brand-dark">{b.booking_id}</b>
                  <p className="text-sm text-slate-500">{b.booking_date} at {b.booking_time} • {b.lab_location}</p>
                  <p className="text-xs text-slate-400 mt-1">Tests: {b.tests?.map((t) => t.name).join(', ') || '—'}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <StatusBadge status={b.status} />
                  <span className="text-xs text-slate-500">WhatsApp: {b.whatsapp?.status || '—'}</span>
                </div>
              </div>
              {b.status === 'report_ready' || b.status === 'completed' ? (
                <div className="mt-3 flex gap-2">
                  <Link to={`/consult-after-report?booking=${b.id}`} className="btn-primary text-xs px-3">🩺 Consult a Doctor Online</Link>
                  {b.report?.report_url && <a href={b.report.report_url} target="_blank" rel="noreferrer" className="btn-outline text-xs px-3">Download PDF</a>}
                </div>
              ) : b.status === 'booked' ? (
                <button onClick={() => act(() => api.put(`/lab/bookings/${b.id}`, { status: 'cancelled' }))} className="btn-ghost text-xs text-red-600 mt-2">Cancel booking</button>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {tab === 'wheelchair' && (
        <div className="space-y-3">
          <h3 className="font-bold text-brand-dark">Wheelchair Bookings</h3>
          {wheelchairs.length === 0 ? <EmptyState text="No wheelchair requests. Request one while booking an appointment." /> : wheelchairs.map((w) => (
            <div key={w.id} className="card flex justify-between items-center">
              <div>
                <b>{w.booking_date}</b> {w.start_time && `at ${w.start_time}`}
                <p className="text-xs text-slate-500">{w.wheelchair_number ? `Assigned: ${w.wheelchair_number}` : 'Awaiting assignment'} {w.mobility_notes && `• ${w.mobility_notes}`}</p>
              </div>
              <StatusBadge status={w.status} />
            </div>
          ))}
        </div>
      )}

      {tab === 'consults' && (
        <div id="consults" className="space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-brand-dark">Video Consultations</h3>
            <Link to="/book" className="btn-teal text-sm">+ Book Video Consult</Link>
          </div>
          {consults.length === 0 ? <EmptyState text="No video consultations." /> : consults.map((c) => (
            <div key={c.id} className="card flex flex-wrap justify-between items-center gap-2">
              <div>
                <b>Dr. {c.doctor_name}</b> — {c.specialization}
                <p className="text-sm text-slate-500">{new Date(c.scheduled_at).toLocaleString()} • Room: {c.room_id}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={c.status} />
                {['scheduled','active'].includes(c.status) && (
                  <button onClick={() => joinConsult(c)} className="btn-teal text-xs px-3">Join Call</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'orders' && (
        <div id="orders" className="space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-brand-dark">Medicine Orders</h3>
            <Link to="/pharmacy" className="btn-teal text-sm">+ Order Medicines</Link>
          </div>
          {orders.length === 0 ? <EmptyState text="No medicine orders." /> : orders.map((o) => (
            <div key={o.id} className="card flex justify-between items-center">
              <div>
                <b>₹{o.total_amount}</b>
                <p className="text-xs text-slate-500">{o.items?.map((i) => `${i.medicine}×${i.quantity}`).join(', ')}</p>
              </div>
              <StatusBadge status={o.status} />
            </div>
          ))}
        </div>
      )}

      {tab === 'nurse' && (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-brand-dark">Nurse Bookings</h3>
            <Link to="/nurse" className="btn-teal text-sm">+ Book Nurse</Link>
          </div>
          {nurseBookings.length === 0 ? <EmptyState text="No nurse bookings." /> : nurseBookings.map((b) => (
            <div key={b.id} className="card flex justify-between items-center">
              <div>
                <b>{b.service_type}</b> — {b.booking_type === 'home' ? 'Home Visit' : 'Hospital'}
                <p className="text-sm text-slate-500">{b.booking_date} at {b.start_time} • {b.nurse_name}</p>
              </div>
              <StatusBadge status={b.status} />
            </div>
          ))}
        </div>
      )}

      {tab === 'records' && (
        <div className="space-y-3">
          <h3 className="font-bold text-brand-dark">Digital Prescriptions</h3>
          {prescriptions.length === 0 ? <EmptyState text="No prescriptions yet." /> : prescriptions.map((p) => (
            <div key={p.id} className="card">
              <div className="flex justify-between">
                <b>Dr. {p.doctor_name}</b>
                <span className="text-xs text-slate-400">{new Date(p.issued_at).toLocaleDateString()}</span>
              </div>
              {p.diagnosis && <p className="text-sm mt-1"><b>Diagnosis:</b> {p.diagnosis}</p>}
              {p.notes && <p className="text-sm text-slate-600 mt-1">{p.notes}</p>}
              {Array.isArray(p.medicines) && p.medicines.length > 0 && (
                <ul className="text-sm mt-2 list-disc list-inside text-slate-600">
                  {p.medicines.map((m, i) => <li key={i}>{m.name || m.medicine} {m.dosage ? `— ${m.dosage}` : ''} {m.duration ? `for ${m.duration}` : ''}</li>)}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-2">
          {notifications.length === 0 ? <EmptyState text="No notifications." /> : notifications.map((n) => (
            <div key={n.id} className={`card ${n.is_read ? 'opacity-60' : ''}`}>
              <b className="text-brand-dark">{n.title}</b>
              <p className="text-sm text-slate-600">{n.message}</p>
              <p className="text-xs text-slate-400">{new Date(n.created_at).toLocaleString()}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
