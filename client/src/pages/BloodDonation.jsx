import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox, EmptyState, StatusBadge } from '../components/ui';

const GROUPS = ['A+','A-','B+','B-','O+','O-','AB+','AB-'];

export default function BloodDonation() {
  const { user } = useAuth();
  const [inventory, setInventory] = useState([]);
  const [requests, setRequests] = useState([]);
  const [donations, setDonations] = useState([]);
  const [rewards, setRewards] = useState(null);
  const [donorProfile, setDonorProfile] = useState(null);
  const [form, setForm] = useState({ blood_group: '', units_required: 1, urgency: 'normal', reason: '' });
  const [donationForm, setDonationForm] = useState({ donation_date: '', hemoglobin_level: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);
  const [cert, setCert] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      setInventory(await api.get('/blood/inventory'));
      if (user) {
        try { setRequests(await api.get('/blood/requests')); } catch {}
        if (user.role === 'blood_donor') {
          try { setDonorProfile(await api.get('/blood/donors/me')); } catch {}
          try { setDonations(await api.get('/blood/donations')); } catch {}
          try { setRewards(await api.get('/blood/rewards')); } catch {}
        }
        if (['admin','doctor'].includes(user.role)) {
          try { setDonations(await api.get('/blood/donations')); } catch {}
        }
      }
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const requestBlood = async (e) => {
    e.preventDefault(); setError(''); setSuccess('');
    try {
      await api.post('/blood/requests', form);
      setSuccess('Blood request submitted. Eligible donors will be notified for urgent requests.');
      setForm({ blood_group: '', units_required: 1, urgency: 'normal', reason: '' });
      load();
    } catch (err) { setError(err.message); }
  };

  const recordDonation = async (e) => {
    e.preventDefault(); setError(''); setSuccess('');
    try {
      await api.post('/blood/donations', { donation_date: donationForm.donation_date || undefined, hemoglobin_level: donationForm.hemoglobin_level || undefined });
      setSuccess('Donation recorded! Reward points added. Stock updated pending verification.');
      setDonationForm({ donation_date: '', hemoglobin_level: '' });
      load();
    } catch (err) { setError(err.message); }
  };

  const verifyDonation = async (id, verified) => {
    try { await api.put(`/blood/donations/${id}/verify`, { verified }); load(); } catch (e) { setError(e.message); }
  };

  const getCert = async (id) => {
    try { setCert(await api.get(`/blood/certificates/${id}`)); } catch (e) { setError(e.message); }
  };

  const updateRequest = async (id, status) => {
    try { await api.put(`/blood/requests/${id}`, { status }); load(); } catch (e) { setError(e.message); }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <h1 className="section-title">Blood Donation</h1>
      <p className="text-slate-500 mt-1">Donate blood, check inventory, request blood and earn rewards.</p>

      <ErrorBox error={error} />
      {success && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl px-4 py-3 text-sm mt-4">{success}</div>}

      {/* Inventory */}
      <div className="card mt-6">
        <h2 className="font-bold text-brand-dark mb-3">🩸 Blood Bank Inventory</h2>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {GROUPS.map((g) => {
            const inv = inventory.find((i) => i.blood_group === g);
            const units = inv?.units_available ?? 0;
            return (
              <div key={g} className={`rounded-xl p-3 text-center ${units <= (inv?.minimum_required || 5) ? 'bg-red-50 border border-red-200' : 'bg-emerald-50 border border-emerald-200'}`}>
                <div className="font-extrabold text-lg text-brand-dark">{g}</div>
                <div className="text-xs text-slate-500">{units} units</div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mt-6">
        {/* Request blood */}
        {user && ['patient','admin','doctor'].includes(user.role) && (
          <div className="card">
            <h2 className="font-bold text-brand-dark mb-3">Request Blood</h2>
            <form onSubmit={requestBlood} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="float-field">
                  <select className="input" id="blood-group-req" required placeholder=" " value={form.blood_group} onChange={(e) => setForm({ ...form, blood_group: e.target.value })}>
                    <option value="">Blood group *</option>
                    {GROUPS.map((g) => <option key={g}>{g}</option>)}
                  </select>
                  <label className="float-label" htmlFor="blood-group-req">Blood Group *</label>
                </div>
                <div className="float-field">
                  <input className="input" id="blood-units" type="number" min={1} required placeholder=" " value={form.units_required} onChange={(e) => setForm({ ...form, units_required: e.target.value })} />
                  <label className="float-label" htmlFor="blood-units">Units *</label>
                </div>
              </div>
              <div className="float-field">
                <select className="input" id="blood-urgency" placeholder=" " value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value })}>
                  <option value="normal">Normal</option><option value="urgent">Urgent</option><option value="critical">Critical</option>
                </select>
                <label className="float-label" htmlFor="blood-urgency">Urgency</label>
              </div>
              <div className="float-field">
                <input className="input" id="blood-reason" placeholder=" " value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
                <label className="float-label" htmlFor="blood-reason">Reason (optional)</label>
              </div>
              <button className="btn-primary w-full">Submit Request</button>
            </form>
          </div>
        )}

        {/* Donor panel */}
        {user?.role === 'blood_donor' && (
          <div className="card">
            <h2 className="font-bold text-brand-dark mb-3">🩸 Donor Panel</h2>
            {donorProfile && (
              <div className="text-sm space-y-1 mb-4">
                <p>Blood group: <b>{donorProfile.blood_group}</b> • Eligible: {donorProfile.is_eligible ? '✅ Yes' : '❌ No (pending verification)'}</p>
                <p>Last donation: {donorProfile.last_donation_date || 'Never'}</p>
                {rewards && <p className="text-brand-teal font-semibold">🏆 {rewards.total_points} reward points</p>}
              </div>
            )}
            <form onSubmit={recordDonation} className="space-y-3">
              <h3 className="text-sm font-semibold">Record a Donation</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="float-field">
                  <input className="input" id="donation-date" type="date" placeholder=" " value={donationForm.donation_date} onChange={(e) => setDonationForm({ ...donationForm, donation_date: e.target.value })} />
                  <label className="float-label" htmlFor="donation-date">Donation Date</label>
                </div>
                <div className="float-field">
                  <input className="input" id="donation-hb" placeholder=" " value={donationForm.hemoglobin_level} onChange={(e) => setDonationForm({ ...donationForm, hemoglobin_level: e.target.value })} />
                  <label className="float-label" htmlFor="donation-hb">Hemoglobin (g/dL)</label>
                </div>
              </div>
              <button className="btn-teal w-full">Record Donation</button>
            </form>
          </div>
        )}
      </div>

      {/* Requests list */}
      {requests.length > 0 && (
        <div className="card mt-6">
          <h2 className="font-bold text-brand-dark mb-3">Blood Requests</h2>
          <div className="space-y-2">
            {requests.slice(0, 10).map((r) => (
              <div key={r.id} className="flex items-center justify-between border border-slate-200 rounded-xl px-4 py-3 text-sm">
                <div>
                  <b>{r.blood_group}</b> × {r.units_required} • <StatusBadge status={r.urgency === 'critical' ? 'open' : r.status} />
                  {r.urgency !== 'normal' && <span className="badge bg-red-100 text-red-700 ml-1">{r.urgency}</span>}
                  {r.reason && <span className="text-slate-500 ml-2">{r.reason}</span>}
                </div>
                {['admin','doctor'].includes(user?.role) && r.status === 'open' && (
                  <button onClick={() => updateRequest(r.id, 'fulfilled')} className="btn-teal text-xs px-3">Mark Fulfilled</button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Donations & rewards */}
      {donations.length > 0 && (
        <div className="card mt-6">
          <h2 className="font-bold text-brand-dark mb-3">Donation History</h2>
          <div className="table-scroll">
            <table className="w-full">
              <thead className="bg-slate-50"><tr><th className="th">Date</th><th className="th">Donor</th><th className="th">Group</th><th className="th">Units</th><th className="th">Verified</th><th className="th">Certificate</th></tr></thead>
              <tbody>
                {donations.slice(0, 15).map((d) => (
                  <tr key={d.id} className="border-t border-slate-100">
                    <td className="td">{d.donation_date}</td>
                    <td className="td">{d.donor_name}</td>
                    <td className="td font-bold">{d.blood_group}</td>
                    <td className="td">{d.units_collected}</td>
                    <td className="td"><StatusBadge status={d.verified ? 'approved' : 'pending'} /></td>
                    <td className="td">
                      {['blood_donor','admin'].includes(user?.role) && <button onClick={() => getCert(d.id)} className="text-brand-blue text-xs font-semibold">Certificate</button>}
                      {['admin','doctor'].includes(user?.role) && !d.verified && <button onClick={() => verifyDonation(d.id, true)} className="text-emerald-600 text-xs font-semibold ml-2">Verify</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {rewards && (
        <div className="card mt-6">
          <h2 className="font-bold text-brand-dark mb-3">🎖️ Rewards & Badges</h2>
          <p className="text-sm text-slate-600 mb-3">Total points: <b className="text-brand-teal">{rewards.total_points}</b></p>
          <div className="flex flex-wrap gap-2">
            {rewards.rewards.map((r) => (
              <span key={r.id} className="badge bg-amber-100 text-amber-800">{r.badge || 'Donor'} +{r.points} pts</span>
            ))}
          </div>
        </div>
      )}

      {/* Certificate modal */}
      {cert && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setCert(null)}>
          <div className="bg-white rounded-2xl p-8 max-w-md w-full text-center" onClick={(e) => e.stopPropagation()}>
            <div className="text-4xl mb-2">🏅</div>
            <h3 className="text-xl font-extrabold text-brand-dark">Certificate of Blood Donation</h3>
            <p className="text-sm text-slate-500 mt-1">This certifies that</p>
            <p className="text-lg font-bold">{cert.donor_name}</p>
            <p className="text-sm text-slate-600 mt-2">donated <b>{cert.units_collected} unit(s) of {cert.blood_group} blood</b> on <b>{cert.donation_date}</b></p>
            <p className="text-xs text-slate-400 mt-4">Certificate ID: {cert.certificate_id}</p>
            <button onClick={() => window.print()} className="btn-primary mt-4">Print Certificate</button>
            <button onClick={() => setCert(null)} className="btn-ghost ml-2">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
