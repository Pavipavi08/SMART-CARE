import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox, EmptyState, StatusBadge } from '../components/ui';

export default function DonorDashboard() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [donations, setDonations] = useState([]);
  const [rewards, setRewards] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [requests, setRequests] = useState([]);
  const [cert, setCert] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ donation_date: '', hemoglobin_level: '', units_collected: 1 });
  const [success, setSuccess] = useState('');

  const load = async () => {
    try {
      const [p, d, r, inv, req] = await Promise.all([
        api.get('/blood/donors/me').catch(() => null),
        api.get('/blood/donations').catch(() => []),
        api.get('/blood/rewards').catch(() => null),
        api.get('/blood/inventory').catch(() => []),
        api.get('/blood/requests').catch(() => []),
      ]);
      setProfile(p); setDonations(d); setRewards(r); setInventory(inv); setRequests(req);
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  const donate = async (e) => {
    e.preventDefault(); setError(''); setSuccess('');
    try {
      await api.post('/blood/donations', form);
      setSuccess('Donation recorded! +50 reward points.');
      setForm({ donation_date: '', hemoglobin_level: '', units_collected: 1 });
      load();
    } catch (err) { setError(err.message); }
  };

  const getCert = async (id) => { try { setCert(await api.get(`/blood/certificates/${id}`)); } catch (e) { setError(e.message); } };

  const urgent = requests.filter((r) => r.status === 'open' && r.urgency !== 'normal');

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-extrabold text-brand-dark">Blood Donor Dashboard</h1>
      <p className="text-sm text-slate-500 mb-6">{user?.full_name} • Save lives, earn rewards.</p>
      <ErrorBox error={error} />
      {success && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl px-4 py-3 text-sm mb-4">{success}</div>}

      <div className="grid md:grid-cols-3 gap-4 mb-6">
        <div className="card text-center">
          <div className="text-3xl font-extrabold text-red-600">{profile?.blood_group || '—'}</div>
          <div className="text-xs text-slate-500">Your Blood Group</div>
        </div>
        <div className="card text-center">
          <div className="text-3xl font-extrabold text-brand-teal">{donations.length}</div>
          <div className="text-xs text-slate-500">Total Donations</div>
        </div>
        <div className="card text-center">
          <div className="text-3xl font-extrabold text-amber-600">{rewards?.total_points || 0}</div>
          <div className="text-xs text-slate-500">Reward Points</div>
        </div>
      </div>

      {urgent.length > 0 && (
        <div className="card mb-6 border-red-300 bg-red-50">
          <h3 className="font-bold text-red-700 mb-2">🚨 Urgent Blood Requests</h3>
          {urgent.map((r) => (
            <p key={r.id} className="text-sm text-red-800">{r.blood_group} × {r.units_required} needed — {r.urgency} {r.reason && `• ${r.reason}`}</p>
          ))}
          <p className="text-xs text-red-600 mt-2">Please donate only if eligible. Minimum 84 days between donations.</p>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="space-y-6">
          <form onSubmit={donate} className="card">
            <h3 className="font-bold text-brand-dark mb-3">Record a Donation</h3>
            <div className="grid grid-cols-3 gap-3">
              <div className="float-field"><input className="input" id="don-date" type="date" required placeholder=" " value={form.donation_date} onChange={(e) => setForm({ ...form, donation_date: e.target.value })} /><label className="float-label" htmlFor="don-date">Date</label></div>
              <div className="float-field"><input className="input" id="don-hb" placeholder=" " value={form.hemoglobin_level} onChange={(e) => setForm({ ...form, hemoglobin_level: e.target.value })} /><label className="float-label" htmlFor="don-hb">Hb (g/dL)</label></div>
              <div className="float-field"><input className="input" id="don-units" type="number" min={1} placeholder=" " value={form.units_collected} onChange={(e) => setForm({ ...form, units_collected: e.target.value })} /><label className="float-label" htmlFor="don-units">Units</label></div>
            </div>
            <button className="btn-teal w-full mt-3">Record Donation</button>
          </form>

          <div className="card">
            <h3 className="font-bold text-brand-dark mb-3">Blood Bank Inventory</h3>
            <div className="grid grid-cols-4 gap-2">
              {inventory.map((i) => (
                <div key={i.blood_group} className={`rounded-lg p-2 text-center text-xs ${i.units_available <= i.minimum_required ? 'bg-red-50' : 'bg-emerald-50'}`}>
                  <b>{i.blood_group}</b><br />{i.units_available} units
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card">
            <h3 className="font-bold text-brand-dark mb-3">Donation History</h3>
            {donations.length === 0 ? <EmptyState text="No donations recorded." /> : donations.map((d) => (
              <div key={d.id} className="flex justify-between items-center border-b border-slate-100 py-2.5 last:border-0 text-sm">
                <div>
                  <b>{d.donation_date}</b> • {d.blood_group} × {d.units_collected} unit(s)
                  <p className="text-xs text-slate-400">Hb: {d.hemoglobin_level || '—'} • {d.verified ? 'Verified ✓' : 'Pending verification'}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={d.verified ? 'approved' : 'pending'} />
                  <button onClick={() => getCert(d.id)} className="text-brand-blue text-xs font-semibold">Certificate</button>
                </div>
              </div>
            ))}
          </div>

          {rewards && rewards.rewards.length > 0 && (
            <div className="card">
              <h3 className="font-bold text-brand-dark mb-3">Rewards & Badges</h3>
              <div className="flex flex-wrap gap-2">
                {rewards.rewards.map((r) => (
                  <span key={r.id} className="badge bg-amber-100 text-amber-800">{r.badge || 'Donor'} +{r.points}</span>
                ))}
              </div>
              <p className="text-xs text-slate-400 mt-3">Rewards are for appreciation only — please maintain the recommended 84-day donation interval.</p>
            </div>
          )}
        </div>
      </div>

      {cert && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setCert(null)}>
          <div className="bg-white rounded-2xl p-8 max-w-md w-full text-center" onClick={(e) => e.stopPropagation()}>
            <div className="text-4xl mb-2">🏅</div>
            <h3 className="text-xl font-extrabold text-brand-dark">Certificate of Blood Donation</h3>
            <p className="text-sm text-slate-500 mt-1">This certifies that</p>
            <p className="text-lg font-bold">{cert.donor_name}</p>
            <p className="text-sm text-slate-600 mt-2">donated <b>{cert.units_collected} unit(s) of {cert.blood_group} blood</b> on <b>{cert.donation_date}</b></p>
            <p className="text-xs text-slate-400 mt-4">Certificate ID: {cert.certificate_id}</p>
            <button onClick={() => window.print()} className="btn-primary mt-4">Print</button>
            <button onClick={() => setCert(null)} className="btn-ghost ml-2">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
