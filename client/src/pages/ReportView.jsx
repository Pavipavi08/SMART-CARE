import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Spinner, ErrorBox } from '../components/ui';

// Public secure report viewer — accessed via time-limited WhatsApp link.
export default function ReportView() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/public/reports/${token}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setData(d);
      })
      .catch((e) => setError(e.message));
  }, [token]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
      <div className="card max-w-lg w-full text-center">
        <div className="text-4xl mb-2">🧪</div>
        <h1 className="text-xl font-extrabold text-brand-dark">SMARTCARE Lab Report</h1>
        {error ? <ErrorBox error={error} /> : !data ? <Spinner /> : (
          <div className="mt-4">
            <p className="text-sm text-slate-600">Booking: <b>{data.booking_id}</b></p>
            <p className="text-sm text-slate-600">Status: <b>{data.status}</b></p>
            {data.report_url ? (
              <a href={data.report_url} target="_blank" rel="noreferrer" className="btn-primary mt-4 inline-block">View / Download PDF Report</a>
            ) : (
              <p className="text-sm text-amber-600 mt-3">Report is not yet published. Please check back later.</p>
            )}
            <p className="text-xs text-slate-400 mt-4">This is a secure, time-limited link. Do not share it publicly.</p>
          </div>
        )}
      </div>
    </div>
  );
}
