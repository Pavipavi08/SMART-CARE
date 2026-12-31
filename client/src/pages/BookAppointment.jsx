import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox } from '../components/ui';

export default function BookAppointment() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [doctors, setDoctors] = useState([]);
  const [doctorId, setDoctorId] = useState(params.get('doctor') || '');
  const [date, setDate] = useState('');
  const [type, setType] = useState('in_person');
  const [reason, setReason] = useState('');
  const [slots, setSlots] = useState([]);
  const [slot, setSlot] = useState('');
  const [wheelchair, setWheelchair] = useState(false);
  const [mobilityNotes, setMobilityNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    api.get('/doctors').then(setDoctors).catch(() => {});
  }, []);

  useEffect(() => {
    setSlots([]); setSlot('');
    if (doctorId && date) {
      setLoading(true);
      api.get(`/doctors/${doctorId}/slots?date=${date}`)
        .then((r) => setSlots(r.slots || []))
        .catch((e) => setError(e.message))
        .finally(() => setLoading(false));
    }
  }, [doctorId, date]);

  const book = async (e) => {
    e.preventDefault();
    setError(''); setSuccess(null);
    if (!user) { window.location.href = `/login?next=/book`; return; }
    if (!doctorId || !date || !slot) { setError('Please select doctor, date and time slot'); return; }
    setLoading(true);
    try {
      let wheelchair_booking_id = null;
      if (wheelchair) {
        const wb = await api.post('/wheelchairs', {
          booking_date: date, start_time: slot, mobility_notes: mobilityNotes || 'Requested with appointment',
        });
        wheelchair_booking_id = wb.id;
      }
      const appt = await api.post('/appointments', {
        doctor_id: doctorId, appointment_date: date, start_time: slot,
        type, reason, wheelchair_request: wheelchair, wheelchair_booking_id,
      });
      setSuccess({ id: appt.id, type });
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <h1 className="section-title">Book an Appointment</h1>
      <p className="text-slate-500 mt-1">Choose a doctor, date and available time slot.</p>

      {success ? (
        <div className="card mt-8 text-center">
          <div className="text-5xl mb-3">✅</div>
          <h2 className="text-xl font-bold text-brand-dark">Appointment Confirmed!</h2>
          <p className="text-slate-600 mt-2">Your appointment ID: <b>{success.id.slice(0, 8).toUpperCase()}</b></p>
          <p className="text-sm text-slate-500 mt-1">A confirmation has been sent to your notifications{success.type === 'video' ? ' and a video room link is available in your dashboard.' : '.'}</p>
          <div className="flex gap-3 justify-center mt-6">
            <Link to="/dashboard/patient" className="btn-primary">Go to Dashboard</Link>
            <button onClick={() => { setSuccess(null); setSlot(''); setReason(''); }} className="btn-outline">Book Another</button>
          </div>
        </div>
      ) : (
        <form onSubmit={book} className="card mt-6 space-y-5">
          <ErrorBox error={error} />
          {!user && <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-sm">You will be asked to <Link to="/login" className="font-semibold underline">login</Link> or <Link to="/register" className="font-semibold underline">register</Link> to complete booking.</div>}
          {user && user.role !== 'patient' && <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm">Only patient accounts can book appointments.</div>}

          <div className="float-field">
            <select className="input" id="appt-doctor" required placeholder=" " value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              <option value="">Select a doctor</option>
              {doctors.map((d) => <option key={d.doctor_id} value={d.doctor_id}>{d.full_name} — {d.specialization} (₹{d.consultation_fee})</option>)}
            </select>
            <label className="float-label" htmlFor="appt-doctor">Doctor *</label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="float-field">
              <input className="input" id="appt-date" type="date" required min={today} placeholder=" " value={date} onChange={(e) => setDate(e.target.value)} />
              <label className="float-label" htmlFor="appt-date">Date *</label>
            </div>
            <div>
              <label className="label">Consultation Type</label>
              <div className="grid grid-cols-2 gap-2">
                {[['in_person', '🏥 Hospital Visit'], ['video', '🎥 Video Call']].map(([v, l]) => (
                  <button key={v} type="button" onClick={() => setType(v)}
                    className={`rounded-xl border-2 px-3 py-2.5 text-sm font-medium ${type === v ? 'border-brand-blue bg-brand-light text-brand-blue' : 'border-slate-200 text-slate-600'}`}>{l}</button>
                ))}
              </div>
            </div>
          </div>

          {doctorId && date && (
            <div>
              <label className="label">Available Time Slots</label>
              {loading ? <Spinner label="Loading slots…" /> : slots.length === 0 ? (
                <p className="text-sm text-slate-500 bg-slate-50 rounded-xl p-3">No slots available on this date. Try another day.</p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto">
                  {slots.map((s) => (
                    <button key={s.start} type="button" onClick={() => setSlot(s.start)}
                      className={`rounded-lg border px-2 py-2 text-sm font-medium ${slot === s.start ? 'bg-brand-blue text-white border-brand-blue' : 'border-slate-200 hover:border-brand-blue'}`}>
                      {s.start}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="float-field">
            <textarea className="input" id="appt-reason" rows={2} placeholder=" " value={reason} onChange={(e) => setReason(e.target.value)} />
            <label className="float-label" htmlFor="appt-reason">Reason for visit</label>
          </div>

          <div className="border border-slate-200 rounded-xl p-4">
            <label className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={wheelchair} onChange={(e) => setWheelchair(e.target.checked)} className="w-5 h-5 accent-brand-blue" />
              <span className="font-medium text-sm">♿ Request wheelchair assistance</span>
            </label>
            {wheelchair && (
              <div className="float-field mt-3">
                <textarea className="input" id="appt-mobility" rows={2} placeholder=" " value={mobilityNotes} onChange={(e) => setMobilityNotes(e.target.value)} />
                <label className="float-label" htmlFor="appt-mobility">Mobility assistance requirements (e.g. escort needed)</label>
              </div>
            )}
            <p className="text-xs text-slate-500 mt-2">Staff will review and assign an available wheelchair (WC-001 to WC-012).</p>
          </div>

          <button className="btn-primary w-full" disabled={loading || (user && user.role !== 'patient')}>{loading ? 'Booking…' : 'Confirm Appointment'}</button>
        </form>
      )}
    </div>
  );
}
