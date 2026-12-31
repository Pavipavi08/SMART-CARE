import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox } from '../components/ui';

// After receiving a lab report, patient picks a specialist and books a video consult.
export default function ConsultAfterReport() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const bookingId = params.get('booking');
  const [booking, setBooking] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('10:00');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        if (bookingId) setBooking(await api.get(`/lab/bookings/${bookingId}`));
        setDoctors(await api.get('/doctors'));
      } catch (e) { setError(e.message); }
      finally { setLoading(false); }
    })();
  }, []);

  const consult = async (e) => {
    e.preventDefault(); setError('');
    try {
      const when = `${date}T${time}:00`;
      const c = await api.post('/consultations', { doctor_id: doctorId, scheduled_at: when });
      setSuccess(c);
    } catch (err) { setError(err.message); }
  };

  if (loading) return <div className="p-10"><Spinner /></div>;

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <h1 className="section-title">Consult a Doctor Online</h1>
      <p className="text-slate-500 mt-1">Based on your lab report, select a specialist for a video consultation.</p>

      {booking && (
        <div className="card mt-6 bg-brand-light/50">
          <h3 className="font-bold text-brand-dark">Your Report: {booking.booking_id}</h3>
          <p className="text-sm text-slate-600 mt-1">{booking.tests?.map((t) => t.name).join(', ')}</p>
          {booking.report?.report_url && <a href={booking.report.report_url} target="_blank" rel="noreferrer" className="text-sm text-brand-blue underline">View report PDF</a>}
        </div>
      )}

      {success ? (
        <div className="card mt-6 text-center">
          <div className="text-4xl mb-2">🎥</div>
          <h2 className="font-bold text-brand-dark">Consultation Scheduled!</h2>
          <p className="text-sm text-slate-500 mt-1">Room ID: <b>{success.room_id}</b> • {new Date(success.scheduled_at).toLocaleString()}</p>
          <div className="flex gap-3 justify-center mt-4">
            <button onClick={() => window.open(`/consult/${success.id}`, '_blank')} className="btn-teal">Join Room</button>
            <Link to="/dashboard/patient" className="btn-outline">Dashboard</Link>
          </div>
        </div>
      ) : (
        <form onSubmit={consult} className="card mt-6 space-y-4">
          <ErrorBox error={error} />
          <div className="float-field">
            <select className="input" id="consult-doctor" required placeholder=" " value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              <option value="">Select doctor…</option>
              {doctors.map((d) => <option key={d.doctor_id} value={d.doctor_id}>{d.full_name} — {d.specialization} (₹{d.consultation_fee})</option>)}
            </select>
            <label className="float-label" htmlFor="consult-doctor">Specialist</label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="float-field">
              <input className="input" id="consult-date" type="date" required min={new Date().toISOString().slice(0,10)} placeholder=" " value={date} onChange={(e) => setDate(e.target.value)} />
              <label className="float-label" htmlFor="consult-date">Date</label>
            </div>
            <div className="float-field">
              <input className="input" id="consult-time" type="time" required placeholder=" " value={time} onChange={(e) => setTime(e.target.value)} />
              <label className="float-label" htmlFor="consult-time">Time</label>
            </div>
          </div>
          <p className="text-xs text-slate-500">The doctor will be able to view your shared lab report (consent given during booking).</p>
          <button className="btn-primary w-full">Schedule Video Consultation</button>
        </form>
      )}
    </div>
  );
}
