import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox, EmptyState, StatusBadge } from '../components/ui';

export default function LabDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [reports, setReports] = useState([]);
  const [selected, setSelected] = useState(null); // booking detail
  const [detail, setDetail] = useState(null);
  const [results, setResults] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [tab, setTab] = useState('today');
  const today = new Date().toISOString().slice(0, 10);

  const load = async () => {
    try {
      const [s, b, r] = await Promise.all([
        api.get('/lab/stats').catch(() => null),
        api.get('/lab/bookings').catch(() => []),
        api.get('/lab/reports').catch(() => []),
      ]);
      setStats(s); setBookings(b); setReports(r);
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  const openBooking = async (b) => {
    setSelected(b); setResults([]);
    try { setDetail(await api.get(`/lab/bookings/${b.id}`)); } catch (e) { setError(e.message); }
  };

  const act = async (fn, msg) => {
    try { await fn(); if (msg) setSuccess(msg); load(); if (selected) openBooking(selected); } catch (e) { setError(e.message); }
  };

  const addResult = () => setResults((r) => [...r, { test_id: '', measured_value: '', unit: '', reference_range: '', is_abnormal: false }]);
  const setRes = (i, k, v) => setResults((r) => r.map((x, idx) => idx === i ? { ...x, [k]: v } : x));

  const saveResults = () => act(async () => {
    await api.post(`/lab/samples/${detail.sample.id}/results`, { results: results.filter((r) => r.test_id && r.measured_value !== '') });
    setSuccess('Results saved'); setResults([]);
  }, 'Results saved');

  const collect = () => act(() => api.post(`/lab/bookings/${selected.id}/collect`), 'Sample collected — tracking ID generated');
  const genReport = () => act(() => api.post(`/lab/bookings/${selected.id}/report`), 'Report PDF generated');
  const review = (reportId, action) => act(() => api.put(`/lab/reports/${reportId}/review`, { action }), `Report ${action}`);
  const publish = (reportId) => act(() => api.post(`/lab/reports/${reportId}/publish`), 'Report published — WhatsApp notification sent');

  const todays = bookings.filter((b) => b.booking_date === today);
  const pendingApproval = reports.filter((r) => r.status === 'pending_verification');

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-extrabold text-brand-dark">Lab Technician Dashboard</h1>
      <p className="text-sm text-slate-500 mb-6">Sample collection, testing, report generation and WhatsApp delivery.</p>

      <ErrorBox error={error} />
      {success && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl px-4 py-3 text-sm mb-4">{success}</div>}

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 mb-6">
          {[['Total', stats.total_bookings], ['Pending Collection', stats.pending_collections], ['Processing', stats.samples_processing], ['Awaiting Approval', stats.awaiting_approval], ['Published', stats.completed_reports], ['WhatsApp Sent', stats.whatsapp_sent], ['WA Failed', stats.whatsapp_failed]].map(([l, v]) => (
            <div key={l} className="card !p-3 text-center"><div className="text-xl font-extrabold text-brand-dark">{v}</div><div className="text-xs text-slate-500">{l}</div></div>
          ))}
        </div>
      )}

      <div className="flex gap-1 overflow-x-auto pb-2 mb-4 border-b border-slate-200">
        {[['today', "Today's Bookings"], ['pending', 'Awaiting Approval'], ['reports', 'All Reports']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-t-lg text-sm font-medium whitespace-nowrap ${tab === k ? 'bg-brand-blue text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{l}</button>
        ))}
      </div>

      {tab === 'today' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h3 className="font-bold text-brand-dark">Bookings for {today}</h3>
            {todays.length === 0 ? <EmptyState text="No bookings today." /> : todays.map((b) => (
              <button key={b.id} onClick={() => openBooking(b)} className={`card w-full text-left transition ${selected?.id === b.id ? 'ring-2 ring-brand-blue' : 'hover:shadow'}`}>
                <div className="flex justify-between">
                  <div>
                    <b>{b.booking_id}</b> — {b.patient_name}
                    <p className="text-xs text-slate-500">{b.booking_time} • {b.tests?.length || 0} tests • ₹{b.total_amount}</p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              </button>
            ))}
          </div>

          <div>
            {selected && detail ? (
              <div className="card space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-brand-dark">{detail.booking_id}</h3>
                    <p className="text-sm text-slate-500">{detail.patient_name} • {detail.patient_phone} • BG: {detail.blood_group || '—'}</p>
                  </div>
                  <StatusBadge status={detail.status} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-700 mb-1">Tests:</p>
                  {detail.tests.map((t) => <p key={t.id} className="text-sm text-slate-600">• {t.name} — ₹{t.price}</p>)}
                </div>
                {detail.sample && <p className="text-sm">Sample tracking: <b>{detail.sample.tracking_id}</b> ({detail.sample.status})</p>}

                {detail.status === 'booked' && (
                  <button onClick={collect} className="btn-primary w-full">Collect Sample & Generate Tracking ID</button>
                )}

                {detail.sample && ['collected','processing','tested'].includes(detail.sample.status) && (
                  <div className="border-t border-slate-200 pt-4">
                    <h4 className="font-semibold text-sm text-brand-dark mb-2">Enter Results</h4>
                    {results.length === 0 && detail.results.length > 0 && (
                      <p className="text-xs text-slate-500 mb-2">{detail.results.length} result(s) already entered.</p>
                    )}
                    {results.map((r, i) => (
                      <div key={i} className="grid grid-cols-2 gap-2 mb-2">
                        <div className="float-field"><select className="input" id={`res-test-${i}`} placeholder=" " value={r.test_id} onChange={(e) => setRes(i, 'test_id', e.target.value)}><option value="">Select test…</option>{detail.tests.map((t) => <option key={t.test_id || t.id} value={t.test_id}>{t.name}</option>)}</select><label className="float-label" htmlFor={`res-test-${i}`}>Test</label></div>
                        <div className="float-field"><input className="input" id={`res-val-${i}`} placeholder=" " value={r.measured_value} onChange={(e) => setRes(i, 'measured_value', e.target.value)} /><label className="float-label" htmlFor={`res-val-${i}`}>Value</label></div>
                        <div className="float-field"><input className="input" id={`res-unit-${i}`} placeholder=" " value={r.unit} onChange={(e) => setRes(i, 'unit', e.target.value)} /><label className="float-label" htmlFor={`res-unit-${i}`}>Unit</label></div>
                        <div className="float-field col-span-2"><input className="input" id={`res-ref-${i}`} placeholder=" " value={r.reference_range} onChange={(e) => setRes(i, 'reference_range', e.target.value)} /><label className="float-label" htmlFor={`res-ref-${i}`}>Reference range (e.g. 4-11)</label></div>
                        <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={r.is_abnormal} onChange={(e) => setRes(i, 'is_abnormal', e.target.checked)} className="w-4 h-4 accent-red-600" /> Flag as abnormal</label>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <button onClick={addResult} className="btn-outline text-sm">+ Add Result</button>
                      <button onClick={saveResults} className="btn-teal text-sm">Save Results</button>
                    </div>
                  </div>
                )}

                {detail.sample?.status === 'tested' && !detail.report && (
                  <button onClick={genReport} className="btn-primary w-full">Generate PDF Report</button>
                )}

                {detail.report && (
                  <div className="border-t border-slate-200 pt-4 space-y-2">
                    <p className="text-sm">Report: <StatusBadge status={detail.report.status} /> {detail.report.report_url && <a href={detail.report.report_url} target="_blank" rel="noreferrer" className="text-brand-blue text-xs underline ml-2">View PDF</a>}</p>
                    {detail.report.status === 'pending_verification' && (
                      <div className="flex gap-2">
                        <button onClick={() => act(() => api.put(`/lab/reports/${detail.report.id}/review`, { action: 'approved' }), 'Report approved')} className="btn-teal text-sm">Approve</button>
                        <button onClick={() => act(() => api.put(`/lab/reports/${detail.report.id}/review`, { action: 'rejected' }), 'Report rejected')} className="btn-danger text-sm">Reject</button>
                      </div>
                    )}
                    {detail.report.status === 'approved' && (
                      <button onClick={() => publish(detail.report.id)} className="btn-primary w-full">Publish & Send WhatsApp</button>
                    )}
                  </div>
                )}
              </div>
            ) : <EmptyState text="Select a booking to manage." />}
          </div>
        </div>
      )}

      {tab === 'pending' && (
        <div className="space-y-3">
          {pendingApproval.length === 0 ? <EmptyState text="No reports awaiting verification." /> : pendingApproval.map((r) => (
            <div key={r.id} className="card flex flex-wrap justify-between items-center gap-3">
              <div>
                <b>{r.booking_id}</b> — {r.patient_name}
                <p className="text-xs text-slate-500">Generated {new Date(r.generated_at).toLocaleString()}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => review(r.id, 'approved')} className="btn-teal text-xs px-3">Approve</button>
                <button onClick={() => review(r.id, 'rejected')} className="btn-danger text-xs px-3">Reject</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'reports' && (
        <div className="card table-scroll">
          <table className="w-full">
            <thead className="bg-slate-50"><tr><th className="th">Report</th><th className="th">Booking</th><th className="th">Patient</th><th className="th">Status</th><th className="th">PDF</th><th className="th">Actions</th></tr></thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="td font-mono text-xs">{r.id.slice(0, 8)}</td>
                  <td className="td">{r.booking_id}</td>
                  <td className="td">{r.patient_name}</td>
                  <td className="td"><StatusBadge status={r.status} /></td>
                  <td className="td">{r.report_url && <a href={r.report_url} target="_blank" rel="noreferrer" className="text-brand-blue text-xs underline">PDF</a>}</td>
                  <td className="td">
                    {r.status === 'pending_verification' && <button onClick={() => review(r.id, 'approved')} className="text-teal-600 text-xs font-semibold">Approve</button>}
                    {r.status === 'approved' && <button onClick={() => publish(r.id)} className="text-brand-blue text-xs font-semibold">Publish</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
