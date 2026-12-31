import { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth, dashboardPath } from '../context/AuthContext';

const links = [
  ['/', 'Home'], ['/about', 'About'], ['/doctors', 'Doctors'], ['/book', 'Appointments'],
  ['/blood-tests', 'Blood Tests'], ['/pharmacy', 'Pharmacy'], ['/nurse', 'Nurse Services'],
  ['/donation', 'Blood Donation'], ['/emergency', 'Emergency'], ['/assistant', 'AI Assistant'],
];

export function Layout({ children }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();

  useEffect(() => { setOpen(false); }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-extrabold text-xl text-brand-dark">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-blue to-brand-teal text-white flex items-center justify-center text-lg">+</span>
            SMART<span className="text-brand-blue">CARE</span>
          </Link>
          <nav className="hidden lg:flex items-center gap-1">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'}
                className={({ isActive }) => `px-3 py-2 rounded-lg text-sm font-medium ${isActive ? 'text-brand-blue bg-brand-light' : 'text-slate-600 hover:text-brand-blue hover:bg-slate-50'}`}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden lg:flex items-center gap-2">
            {user ? (
              <>
                <Link to={dashboardPath(user.role)} className="btn-primary">Dashboard</Link>
                <button onClick={logout} className="btn-ghost">Logout</button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-ghost">Login</Link>
                <Link to="/register" className="btn-primary">Register</Link>
              </>
            )}
          </div>
          <button className="lg:hidden p-2 rounded-lg hover:bg-slate-100" onClick={() => setOpen(!open)} aria-label="Menu">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={open ? 'M6 18L18 6M6 6l12 12' : 'M4 6h16M4 12h16M4 18h16'} /></svg>
          </button>
        </div>
        {open && (
          <nav className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 grid gap-1 max-h-[70vh] overflow-y-auto">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'}
                className={({ isActive }) => `px-3 py-2.5 rounded-lg text-sm font-medium ${isActive ? 'text-brand-blue bg-brand-light' : 'text-slate-600'}`}>
                {label}
              </NavLink>
            ))}
            {user ? (
              <>
                <Link to={dashboardPath(user.role)} className="btn-primary mt-2">Dashboard</Link>
                <button onClick={logout} className="btn-ghost">Logout</button>
              </>
            ) : (
              <div className="flex gap-2 mt-2">
                <Link to="/login" className="btn-outline flex-1">Login</Link>
                <Link to="/register" className="btn-primary flex-1">Register</Link>
              </div>
            )}
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-brand-dark text-slate-300 mt-16">
        <div className="max-w-7xl mx-auto px-4 py-10 grid md:grid-cols-4 gap-8 text-sm">
          <div>
            <div className="flex items-center gap-2 font-extrabold text-lg text-white mb-3">
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-brand-blue to-brand-teal text-white flex items-center justify-center">+</span>
              SMARTCARE
            </div>
            <p>AI-powered smart hospital management connecting patients, doctors, nurses, labs and donors.</p>
          </div>
          <div>
            <h4 className="text-white font-semibold mb-2">Services</h4>
            <ul className="space-y-1">
              <li><Link to="/book" className="hover:text-white">Appointments</Link></li>
              <li><Link to="/blood-tests" className="hover:text-white">Blood Tests</Link></li>
              <li><Link to="/pharmacy" className="hover:text-white">Pharmacy</Link></li>
              <li><Link to="/donation" className="hover:text-white">Blood Donation</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-white font-semibold mb-2">Emergency</h4>
            <ul className="space-y-1">
              <li>Ambulance: <b className="text-white">108</b></li>
              <li>Police: <b className="text-white">100</b></li>
              <li>Fire: <b className="text-white">101</b></li>
            </ul>
          </div>
          <div>
            <h4 className="text-white font-semibold mb-2">Contact</h4>
            <p>SMARTCARE Multi-Specialty Hospital<br />Indiranagar, Bengaluru 560038<br />help@smartcare.com | 080-4000-1234</p>
          </div>
        </div>
        <div className="border-t border-slate-700 py-4 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} SMARTCARE. Demo project — not for actual medical use.
        </div>
      </footer>
    </div>
  );
}

export function EmergencyFab() {
  return (
    <Link to="/emergency"
      className="fixed bottom-5 right-5 z-40 bg-red-600 hover:bg-red-700 text-white font-bold px-5 py-3.5 rounded-full shadow-xl flex items-center gap-2 min-h-[48px]">
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>
      Emergency
    </Link>
  );
}
