import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Spinner, ErrorBox, EmptyState, StatusBadge } from '../components/ui';

export default function Pharmacy() {
  const { user } = useAuth();
  const [meds, setMeds] = useState([]);
  const [q, setQ] = useState('');
  const [cart, setCart] = useState({}); // medicine_id -> qty
  const [orders, setOrders] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [prescriptionId, setPrescriptionId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = async () => {
    setLoading(true);
    try { setMeds(await api.get(`/pharmacy/medicines${q ? `?q=${encodeURIComponent(q)}` : ''}`)); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  const loadOrders = async () => {
    if (['patient','admin'].includes(user?.role)) {
      try { setOrders(await api.get('/pharmacy/orders')); } catch {}
      if (user?.role === 'patient') {
        try { setPrescriptions(await api.get('/prescriptions')); } catch {}
      }
    }
  };
  useEffect(() => { load(); loadOrders(); }, []);

  const add = (m) => setCart((c) => ({ ...c, [m.id]: Math.min((c[m.id] || 0) + 1, m.stock_quantity) }));
  const setQty = (id, qty) => setCart((c) => { const n = { ...c }; if (qty <= 0) delete n[id]; else n[id] = qty; return n; });

  const items = Object.entries(cart).map(([medicine_id, quantity]) => ({ medicine_id, quantity }));
  const cartTotal = items.reduce((s, it) => s + (Number(meds.find((m) => m.id === it.medicine_id)?.price || 0) * it.quantity), 0);
  const cartHasRx = items.some((it) => meds.find((m) => m.id === it.medicine_id)?.requires_prescription);

  const placeOrder = async () => {
    setError(''); setSuccess('');
    if (!user) { window.location.href = '/login'; return; }
    if (!items.length) { setError('Cart is empty'); return; }
    if (cartHasRx && !prescriptionId) {
      setError('Your cart contains prescription-only medicines. Please select a prescription below.');
      return;
    }
    try {
      await api.post('/pharmacy/orders', { items, delivery_address: 'Hospital pickup / home delivery', prescription_id: prescriptionId || undefined });
      setSuccess('Order placed successfully! Track it in My Orders.');
      setCart({}); setPrescriptionId(''); loadOrders(); load();
    } catch (e) { setError(e.message); }
  };

  const cancelOrder = async (id) => {
    try { await api.put(`/pharmacy/orders/${id}`, { status: 'cancelled' }); loadOrders(); } catch (e) { setError(e.message); }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <h1 className="section-title">Pharmacy</h1>
      <p className="text-slate-500 mt-1">Search medicines, check availability and place orders.</p>

      <div className="flex gap-2 mt-6 max-w-xl">
        <div className="float-field flex-1">
          <input className="input" id="pharmacy-search" placeholder=" " value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
          <label className="float-label" htmlFor="pharmacy-search">Search by medicine name…</label>
        </div>
        <button onClick={load} className="btn-outline">Search</button>
      </div>

      <ErrorBox error={error} />
      {success && <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl px-4 py-3 text-sm mt-4">{success}</div>}

      {loading ? <Spinner /> : (
        <div className="grid lg:grid-cols-3 gap-6 mt-6">
          <div className="lg:col-span-2 space-y-3">
            {meds.length === 0 && <EmptyState text="No medicines found." />}
            {meds.map((m) => (
              <div key={m.id} className="card flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-semibold text-brand-dark">{m.name}</h3>
                  <p className="text-xs text-slate-500">{m.generic_name} • {m.category}</p>
                  <div className="flex gap-2 mt-1.5">
                    <span className="badge bg-slate-100 text-slate-600">₹{m.price}</span>
                    <span className={`badge ${m.stock_quantity > m.min_stock_level ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>Stock: {m.stock_quantity}</span>
                    {m.requires_prescription && <span className="badge bg-amber-100 text-amber-700">Rx required</span>}
                  </div>
                  {m.expiry_date && <p className="text-xs text-slate-400 mt-1">Expires: {m.expiry_date}</p>}
                </div>
                <button onClick={() => add(m)} disabled={m.stock_quantity === 0} className="btn-teal whitespace-nowrap">+ Add</button>
              </div>
            ))}
          </div>

          <div className="space-y-6">
            <div className="card sticky top-24">
              <h3 className="font-bold text-brand-dark mb-3">🛒 Your Cart</h3>
              {items.length === 0 ? <p className="text-sm text-slate-400">Cart is empty.</p> : (
                <div className="space-y-2 mb-4">
                  {items.map((it) => {
                    const m = meds.find((x) => x.id === it.medicine_id);
                    return (
                      <div key={it.medicine_id} className="flex items-center justify-between text-sm">
                        <span className="truncate">{m?.name} × {it.quantity} {m?.requires_prescription && <span className="badge bg-amber-100 text-amber-700 ml-1">Rx</span>}</span>
                        <div className="flex items-center gap-1">
                          <button onClick={() => setQty(it.medicine_id, it.quantity - 1)} className="w-7 h-7 rounded-lg bg-slate-100">−</button>
                          <button onClick={() => setQty(it.medicine_id, it.quantity + 1)} className="w-7 h-7 rounded-lg bg-slate-100">+</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="border-t border-slate-200 pt-3 flex justify-between font-bold text-brand-dark mb-3">
                <span>Total</span><span>₹{cartTotal}</span>
              </div>
              {cartHasRx && (
                <div className="mb-3">
                  {prescriptions.length === 0 ? (
                    <div className="text-xs text-amber-700 bg-amber-50 rounded-lg p-2">
                      You have no prescriptions on file — prescription-only medicines can't be ordered yet.
                      <a href="/book" className="block font-semibold text-brand-blue underline mt-1">Book a doctor consultation to get a prescription →</a>
                    </div>
                  ) : (
                    <>
                      <div className="float-field">
                        <select className="input !py-2 text-sm" id="rx-prescription" placeholder=" " value={prescriptionId} onChange={(e) => setPrescriptionId(e.target.value)}>
                          <option value="">Select prescription…</option>
                          {prescriptions.map((p) => (
                            <option key={p.id} value={p.id}>Dr. {p.doctor_name} — {new Date(p.issued_at).toLocaleDateString()}{p.diagnosis ? ` (${p.diagnosis})` : ''}</option>
                          ))}
                        </select>
                        <label className="float-label" htmlFor="rx-prescription">Prescription required *</label>
                      </div>
                      {prescriptionId && (() => {
                        const p = prescriptions.find((x) => x.id === prescriptionId);
                        if (!p) return null;
                        const medsList = Array.isArray(p.medicines) ? p.medicines : String(p.medicines || '').split('\n').filter(Boolean).map((l) => {
                          const [name, dosage] = l.split('|').map((s) => s.trim());
                          return { name, dosage };
                        });
                        return medsList.length ? (
                          <div className="mt-2 bg-emerald-50 border border-emerald-200 rounded-lg p-2 text-xs text-emerald-800">
                            <b>Covered medicines:</b>
                            <ul className="list-disc ml-4 mt-1">
                              {medsList.map((m, i) => <li key={i}>{m.name}{m.dosage ? ` — ${m.dosage}` : ''}</li>)}
                            </ul>
                          </div>
                        ) : null;
                      })()}
                    </>
                  )}
                </div>
              )}
              <button onClick={placeOrder} className="btn-primary w-full" disabled={!items.length}>Place Order</button>
            </div>

            {orders.length > 0 && (
              <div className="card">
                <h3 className="font-bold text-brand-dark mb-3">My Orders</h3>
                <div className="space-y-2">
                  {orders.slice(0, 6).map((o) => (
                    <div key={o.id} className="border border-slate-200 rounded-xl p-3 text-sm">
                      <div className="flex justify-between"><b>₹{o.total_amount}</b><StatusBadge status={o.status} /></div>
                      <p className="text-xs text-slate-500 mt-1">{new Date(o.created_at).toLocaleDateString()} • {o.items?.map((i) => `${i.medicine}×${i.quantity}`).join(', ')}</p>
                      {o.status === 'pending' && <button onClick={() => cancelOrder(o.id)} className="text-xs text-red-600 font-semibold mt-1">Cancel order</button>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
