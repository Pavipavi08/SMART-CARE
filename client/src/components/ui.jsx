export function StatusBadge({ status }) {
  const colors = {
    booked: 'bg-blue-100 text-blue-700', confirmed: 'bg-emerald-100 text-emerald-700',
    completed: 'bg-slate-200 text-slate-700', cancelled: 'bg-red-100 text-red-700',
    no_show: 'bg-amber-100 text-amber-700', pending: 'bg-amber-100 text-amber-700',
    approved: 'bg-emerald-100 text-emerald-700', rejected: 'bg-red-100 text-red-700',
    assigned: 'bg-blue-100 text-blue-700', in_use: 'bg-purple-100 text-purple-700',
    returned: 'bg-slate-200 text-slate-700', accepted: 'bg-emerald-100 text-emerald-700',
    reported: 'bg-red-100 text-red-700', acknowledged: 'bg-amber-100 text-amber-700',
    in_progress: 'bg-blue-100 text-blue-700', resolved: 'bg-emerald-100 text-emerald-700',
    closed: 'bg-slate-200 text-slate-700', scheduled: 'bg-blue-100 text-blue-700',
    active: 'bg-emerald-100 text-emerald-700', sample_collected: 'bg-blue-100 text-blue-700',
    processing: 'bg-amber-100 text-amber-700', report_ready: 'bg-emerald-100 text-emerald-700',
    paid: 'bg-emerald-100 text-emerald-700', delivered: 'bg-emerald-100 text-emerald-700',
    ready: 'bg-blue-100 text-blue-700', confirmed_order: 'bg-emerald-100 text-emerald-700',
    open: 'bg-red-100 text-red-700', fulfilled: 'bg-emerald-100 text-emerald-700',
    waiting: 'bg-amber-100 text-amber-700', called: 'bg-blue-100 text-blue-700',
    in_consultation: 'bg-purple-100 text-purple-700', published: 'bg-emerald-100 text-emerald-700',
    pending_verification: 'bg-amber-100 text-amber-700', draft: 'bg-slate-200 text-slate-700',
  };
  return <span className={`badge ${colors[status] || 'bg-slate-100 text-slate-600'}`}>{String(status || 'unknown').replace(/_/g, ' ')}</span>;
}

export function Spinner({ label = 'Loading…' }) {
  return <div className="flex items-center gap-3 text-slate-500 py-8 justify-center"><div className="w-6 h-6 border-2 border-brand-blue border-t-transparent rounded-full animate-spin" />{label}</div>;
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm">{error}</div>;
}

export function EmptyState({ text = 'No records found.' }) {
  return <div className="text-center text-slate-400 py-10 text-sm">{text}</div>;
}
