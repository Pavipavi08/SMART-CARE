import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox, StatusBadge } from '../components/ui';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, CartesianGrid } from 'recharts';

const COLORS = ['#1e6fd9', '#0d9488', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6'];

export default function AdminDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [users, setUsers] = useState([]);
  const [meds, setMeds] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [accidents, setAccidents] = useState([]);
  const [labStats, setLabStats] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');

  const load = async () => {
    try {
      const [a, u, m, ls, acc, ls2] = await Promise.all([
        api.get('/admin/analytics').catch(() => null),
        api.get('/admin/users').catch(() => []),
        api.get('/pharmacy/medicines').catch(() => []),
        api.get('/pharmacy/alerts/low-stock').catch(() => []),
        api.get('/accidents').catch(() => []),
        api.get('/lab/stats').catch(() => null),
      ]);
      setData(a); setUsers(u); setMeds(m); setLowStock(ls); setAccidents(acc); setLabStats(ls2);
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  const toggleUser = async (u) => {
    try { await api.put(`/admin/users/${u.id}/status`, { is_active: !u.is_active }); load(); } catch (e) { setError(e.message); }
  };
  const updateMedStock = async (m, qty) => {
    try { await api.put(`/pharmacy/medicines/${m.id}`, { stock_quantity: qty }); load(); } catch (e) { setError(e.message); }
  };
  const updateBlood = async (group, units) => {
    try { await api.put(`/blood/inventory/${group}`, { units_available: units }); load(); } catch (e) { setError(e.message); }
  };
  const updateAccident = async (id, status) => {
    try { await api.put(`/accidents/${id}`, { status }); load(); } catch (e) { setError(e.message); }
  };

  if (!data) return <div className="p-8"><Spinner label="Loading analytics…" /><ErrorBox error={error} /></div>;
  const t = data.totals;

  const statCards = [
    ['Patients', t.patients, '👥'], ['Doctors', t.doctors, '🩺'], ['Nurses', t.nurses, '💉'],
    ['Lab Techs', t.labTechnicians, '🧪'], ['Donors', t.bloodDonors, '🩸'],
    ['Today\'s Appts', t.todayAppointments, '📅'], ['Total Appts', t.totalAppointments, '📋'],
    ['Cancelled', t.cancelledAppointments, '❌'], ['Video Consults', t.activeVideoConsultations, '🎥'],
    ['Pending Wheelchairs', t.pendingWheelchairs, '♿'], ['Pending Nurse', t.pendingNurseBookings, '⏳'],
    ['Open Blood Req', t.openBloodRequests, '🩸'], ['Low Stock', t.lowStockMedicines, '⚠️'],
    ['Lab Pending', t.pendingLabReports, '🔬'], ['Accidents Open', t.openAccidentReports, '🚨'],
    ['WA Sent', t.whatsappSent, '💬'], ['Revenue (₹)', t.revenue.toLocaleString('en-IN'), '💰'],
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-extrabold text-brand-dark">Admin Dashboard</h1>
      <p className="text-sm text-slate-500 mb-6">Hospital-wide analytics and management • {user?.full_name}</p>
      <ErrorBox error={error} />

      <div className="flex gap-1 overflow-x-auto pb-2 mb-4 border-b border-slate-200">
        {[['overview','Overview'],['queues','Live Queues'],['users','Users'],['medicines','Medicines'],['blood','Blood Bank'],['accidents','Accidents'],['lab','Lab & WhatsApp']].map(([k,l]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-t-lg text-sm font-medium whitespace-nowrap ${tab===k?'bg-brand-blue text-white':'text-slate-600 hover:bg-slate-100'}`}>{l}</button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 mb-8">
            {statCards.map(([l, v, icon]) => (
              <div key={l} className="card !p-4">
                <div className="text-xl">{icon}</div>
                <div className="text-xl font-extrabold text-brand-dark mt-1">{v}</div>
                <div className="text-xs text-slate-500">{l}</div>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="card">
              <h3 className="font-bold text-brand-dark mb-3">Appointments — Last 14 Days</h3>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={data.appointmentsByDay}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="day" tick={{ fontSize: 10 }} tickFormatter={(d) => d.slice(5)} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="count" stroke="#1e6fd9" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="card">
              <h3 className="font-bold text-brand-dark mb-3">Appointments by Type</h3>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={data.appointmentsByType} dataKey="count" nameKey="type" outerRadius={80} label>
                    {data.appointmentsByType.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      {tab === 'queues' && (
        <div className="space-y-4">
          {data.liveQueues.length === 0 ? <p className="text-slate-500">No active queues today.</p> : data.liveQueues.map((q) => (
            <div key={q.doctor_id} className="card">
              <h3 className="font-bold text-brand-dark mb-3">{q.doctor_name} — {q.waiting} waiting</h3>
              <div className="table-scroll">
                <table className="w-full">
                  <thead className="bg-slate-50"><tr><th className="th">#</th><th className="th">Patient</th><th className="th">Status</th><th className="th">Est. Wait</th></tr></thead>
                  <tbody>
                    {q.queue.map((e) => (
                      <tr key={e.id} className="border-t border-slate-100">
                        <td className="td">{e.position}</td><td className="td">{e.patient_name}</td>
                        <td className="td"><StatusBadge status={e.status} /></td><td className="td">{e.estimated_wait_min ?? '—'} min</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="card table-scroll">
          <table className="w-full">
            <thead className="bg-slate-50"><tr><th className="th">Name</th><th className="th">Email</th><th className="th">Role</th><th className="th">Phone</th><th className="th">Status</th><th className="th">Action</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="td font-medium">{u.full_name}</td><td className="td">{u.email}</td>
                  <td className="td"><span className="badge bg-brand-light text-brand-blue">{u.role}</span></td>
                  <td className="td">{u.phone || '—'}</td>
                  <td className="td"><StatusBadge status={u.is_active ? 'approved' : 'cancelled'} /></td>
                  <td className="td"><button onClick={() => toggleUser(u)} className={`text-xs font-semibold ${u.is_active ? 'text-red-600' : 'text-emerald-600'}`}>{u.is_active ? 'Deactivate' : 'Activate'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'medicines' && (
        <div className="space-y-4">
          {lowStock.length > 0 && (
            <div className="card border-amber-300 bg-amber-50">
              <h3 className="font-bold text-amber-800 mb-2">⚠️ Low Stock Alerts ({lowStock.length})</h3>
              {lowStock.map((m) => <p key={m.id} className="text-sm text-amber-800">{m.name}: {m.stock_quantity} left (min {m.min_stock_level})</p>)}
            </div>
          )}
          <div className="card table-scroll">
            <table className="w-full">
              <thead className="bg-slate-50"><tr><th className="th">Medicine</th><th className="th">Category</th><th className="th">Price</th><th className="th">Stock</th><th className="th">Expiry</th><th className="th">Update Stock</th></tr></thead>
              <tbody>
                {meds.map((m) => (
                  <tr key={m.id} className="border-t border-slate-100">
                    <td className="td font-medium">{m.name}{m.requires_prescription && <span className="badge bg-amber-100 text-amber-700 ml-2">Rx</span>}</td>
                    <td className="td">{m.category}</td><td className="td">₹{m.price}</td>
                    <td className="td"><span className={m.stock_quantity <= m.min_stock_level ? 'text-red-600 font-bold' : ''}>{m.stock_quantity}</span></td>
                    <td className="td">{m.expiry_date || '—'}</td>
                    <td className="td">
                      <input type="number" defaultValue={m.stock_quantity} className="input !w-24 !py-1 text-sm" id={`stock-${m.id}`} />
                      <button onClick={() => updateMedStock(m, Number(document.getElementById(`stock-${m.id}`).value))} className="btn-teal text-xs px-3 ml-2">Save</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'blood' && (
        <div className="card">
          <h3 className="font-bold text-brand-dark mb-4">Blood Bank Inventory Management</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {data.bloodInventory.map((i) => (
              <div key={i.blood_group} className="border border-slate-200 rounded-xl p-4 text-center">
                <div className="font-extrabold text-xl">{i.blood_group}</div>
                <div className="text-2xl font-bold text-brand-dark my-1">{i.units_available}</div>
                <div className="text-xs text-slate-500 mb-2">units (min {i.minimum_required})</div>
                <div className="flex gap-1 justify-center">
                  <button onClick={() => updateBlood(i.blood_group, i.units_available - 1)} className="w-8 h-8 rounded-lg bg-red-100 text-red-700 font-bold">−</button>
                  <button onClick={() => updateBlood(i.blood_group, i.units_available + 1)} className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 font-bold">+</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'accidents' && (
        <div className="space-y-3">
          {accidents.length === 0 ? <p className="text-slate-500">No accident reports.</p> : accidents.map((r) => (
            <div key={r.id} className="card flex flex-wrap justify-between items-center gap-3">
              <div>
                <b className="text-red-700">{r.report_id}</b> — {r.location}
                <p className="text-sm text-slate-500">{r.incident_date} {r.incident_time} • {r.patient_name || 'Unknown patient'}</p>
                {r.description && <p className="text-xs text-slate-400 mt-1">{r.description}</p>}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={r.status} />
                {r.status === 'reported' && <button onClick={() => updateAccident(r.id, 'acknowledged')} className="btn-teal text-xs px-3">Acknowledge</button>}
                {['acknowledged','reported'].includes(r.status) && <button onClick={() => updateAccident(r.id, 'in_progress')} className="btn-primary text-xs px-3">In Progress</button>}
                {!['resolved','closed'].includes(r.status) && <button onClick={() => updateAccident(r.id, 'resolved')} className="btn-outline text-xs px-3">Resolve</button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'lab' && labStats && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[['Total Bookings', labStats.total_bookings], ['Pending Collection', labStats.pending_collections], ['Processing', labStats.samples_processing], ['Awaiting Approval', labStats.awaiting_approval], ['Published', labStats.completed_reports], ['WhatsApp Sent', labStats.whatsapp_sent], ['WA Failed', labStats.whatsapp_failed]].map(([l,v]) => (
              <div key={l} className="card !p-3 text-center"><div className="text-lg font-extrabold text-brand-dark">{v}</div><div className="text-xs text-slate-500">{l}</div></div>
            ))}
          </div>
          <div className="card">
            <h3 className="font-bold text-brand-dark mb-2">Consultations booked via lab reports</h3>
            <p className="text-2xl font-extrabold text-brand-teal">{labStats.consults_from_reports}</p>
          </div>
        </div>
      )}
    </div>
  );
}
