import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { Spinner, ErrorBox, EmptyState } from '../components/ui';

export default function Doctors() {
  const [doctors, setDoctors] = useState([]);
  const [spec, setSpec] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async (s = spec) => {
    setLoading(true); setError('');
    try {
      const q = s ? `?specialization=${encodeURIComponent(s)}` : '';
      setDoctors(await api.get(`/doctors${q}`));
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(''); }, []);

  const specializations = [...new Set(doctors.map((d) => d.specialization))];

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <h1 className="section-title">Our Doctors</h1>
      <p className="text-slate-500 mt-1">Find the right specialist and book an appointment.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <button onClick={() => { setSpec(''); load(''); }} className={`px-3.5 py-2 rounded-full text-sm font-medium ${!spec ? 'bg-brand-blue text-white' : 'bg-slate-100 text-slate-600'}`}>All</button>
        {['Cardiologist','General Physician','Pediatrician','Dermatologist','Orthopedic Surgeon','Gynecologist'].map((s) => (
          <button key={s} onClick={() => { setSpec(s); load(s); }} className={`px-3.5 py-2 rounded-full text-sm font-medium ${spec === s ? 'bg-brand-blue text-white' : 'bg-slate-100 text-slate-600'}`}>{s}</button>
        ))}
      </div>
      <ErrorBox error={error} />
      {loading ? <Spinner /> : doctors.length === 0 ? <EmptyState text="No doctors found." /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-6">
          {doctors.map((d) => (
            <div key={d.doctor_id} className="card hover:shadow-md transition-shadow">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-blue to-brand-teal text-white flex items-center justify-center text-xl font-bold">
                  {d.full_name.split(' ').map((w) => w[0]).slice(1, 3).join('')}
                </div>
                <div>
                  <h3 className="font-bold text-brand-dark">{d.full_name}</h3>
                  <p className="text-sm text-brand-blue font-medium">{d.specialization}</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-slate-50 rounded-lg py-2"><div className="font-bold text-brand-dark">{d.experience_years}+ yrs</div><div className="text-slate-500">Experience</div></div>
                <div className="bg-slate-50 rounded-lg py-2"><div className="font-bold text-brand-dark">₹{d.consultation_fee}</div><div className="text-slate-500">Consult fee</div></div>
                <div className="bg-slate-50 rounded-lg py-2"><div className="font-bold text-brand-dark">{d.department || '—'}</div><div className="text-slate-500">Dept</div></div>
              </div>
              {d.bio && <p className="text-xs text-slate-500 mt-3 line-clamp-2">{d.bio}</p>}
              <div className="flex gap-2 mt-4">
                <Link to={`/book?doctor=${d.doctor_id}`} className="btn-primary flex-1 text-center">Book</Link>
                {d.video_consult_enabled && <span className="badge bg-teal-100 text-teal-700 self-center">Video</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
