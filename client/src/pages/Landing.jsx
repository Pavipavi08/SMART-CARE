import { Link } from 'react-router-dom';

const services = [
  { to: '/book', icon: '📅', title: 'Doctor Appointments', desc: 'Book in-person or video consultations with specialists. Smart slot management prevents double booking.' },
  { to: '/doctors', icon: '🩺', title: 'Find Doctors', desc: 'Browse cardiologists, pediatricians, dermatologists and more with fees and experience.' },
  { to: '/blood-tests', icon: '🧪', title: 'Blood Test Booking', desc: 'CBC, thyroid, lipid, LFT, KFT and more. WhatsApp report delivery after verification.' },
  { to: '/pharmacy', icon: '💊', title: 'Pharmacy', desc: 'Search medicines, check stock, place orders with prescription support.' },
  { to: '/nurse', icon: '💉', title: 'Nurse Services', desc: 'Book nurses for injections and vaccinations, hospital or home visits.' },
  { to: '/donation', icon: '🩸', title: 'Blood Donation', desc: 'Register as a donor, track donations, earn reward points and certificates.' },
];

const features = [
  { title: 'AI Waiting Time Prediction', desc: 'Live queue status and estimated wait times powered by historical consultation data.' },
  { title: 'Wheelchair Booking', desc: 'Reserve wheelchairs in advance with mobility assistance notes for staff.' },
  { title: 'Accessible Telemedicine', desc: 'Secure video consultations designed for patients with disabilities.' },
  { title: 'Digital Health Records', desc: 'Prescriptions, lab reports and consultation notes in one secure place.' },
  { title: 'WhatsApp Reports', desc: 'Verified lab reports delivered on WhatsApp with time-limited secure links.' },
  { title: 'Emergency Reporting', desc: 'A separate accident reporting module to alert hospital emergency staff.' },
];

export default function Landing() {
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-light via-white to-emerald-50">
        <div className="max-w-7xl mx-auto px-4 py-16 md:py-24 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <span className="badge bg-brand-teal/10 text-brand-teal mb-4">AI-Powered Healthcare Platform</span>
            <h1 className="text-4xl md:text-5xl font-extrabold text-brand-dark leading-tight">
              SMART<span className="text-brand-blue">CARE</span>
            </h1>
            <p className="mt-4 text-lg text-slate-600 max-w-lg">
              Your smart hospital companion — book appointments, predict waiting times, consult doctors online,
              get lab reports on WhatsApp and manage every healthcare need in one place.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="btn-primary text-base px-6 py-3">Get Started Free</Link>
              <Link to="/book" className="btn-outline text-base px-6 py-3">Book Appointment</Link>
              <Link to="/assistant" className="btn-teal text-base px-6 py-3">Try AI Assistant</Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-6 text-sm text-slate-500">
              <span>✓ 6 user roles</span><span>✓ 29 database entities</span><span>✓ Fully responsive</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {[
              ['⏱️', 'AI Wait Prediction', 'Know your wait before you arrive'],
              ['🎥', 'Video Consults', 'Accessible telemedicine'],
              ['🩸', 'Blood Bank', 'Live group-wise inventory'],
              ['💊', 'Pharmacy', 'Medicines delivered to you'],
            ].map(([icon, t, d]) => (
              <div key={t} className="card hover:shadow-md transition-shadow">
                <div className="text-3xl mb-2">{icon}</div>
                <div className="font-semibold text-brand-dark">{t}</div>
                <div className="text-xs text-slate-500 mt-1">{d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* About */}
      <section id="about" className="max-w-7xl mx-auto px-4 py-16">
        <h2 className="section-title text-center">About SMARTCARE</h2>
        <p className="text-center text-slate-600 max-w-3xl mx-auto mt-4">
          SMARTCARE connects patients, doctors, nurses, laboratory technicians, blood donors and administrators
          through one centralized digital healthcare platform. It simplifies hospital services, reduces waiting
          time, improves accessibility for people with disabilities, digitizes medical records, simplifies blood
          donation and provides AI-assisted care — all in a fully responsive web application.
        </p>
      </section>

      {/* Services */}
      <section className="bg-slate-50 py-16">
        <div className="max-w-7xl mx-auto px-4">
          <h2 className="section-title text-center">Hospital Services</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-10">
            {services.map((s) => (
              <Link key={s.to} to={s.to} className="card hover:shadow-lg hover:-translate-y-1 transition-all group">
                <div className="text-3xl mb-3">{s.icon}</div>
                <h3 className="font-bold text-brand-dark group-hover:text-brand-blue">{s.title}</h3>
                <p className="text-sm text-slate-500 mt-1">{s.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Smart features */}
      <section className="max-w-7xl mx-auto px-4 py-16">
        <h2 className="section-title text-center">Intelligent Features</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-10">
          {features.map((f, i) => (
            <div key={f.title} className="card border-t-4 border-brand-blue/60">
              <div className="w-10 h-10 rounded-xl bg-brand-light text-brand-blue font-extrabold flex items-center justify-center mb-3">{i + 1}</div>
              <h3 className="font-bold text-brand-dark">{f.title}</h3>
              <p className="text-sm text-slate-500 mt-1">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Blood test workflow */}
      <section className="bg-gradient-to-r from-brand-blue to-brand-teal text-white py-16">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <h2 className="text-3xl font-extrabold">Complete Blood Test Workflow</h2>
          <p className="mt-3 text-white/80 max-w-2xl mx-auto">From booking to WhatsApp report delivery and online doctor consultation — fully digital.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 text-sm">
            {['Book Tests', 'Visit Lab', 'Sample Collection', 'Lab Testing', 'Verification', 'WhatsApp Report', 'Consult Doctor'].map((s, i, arr) => (
              <div key={s} className="flex items-center gap-3">
              <span className="bg-white/15 rounded-xl px-4 py-2.5 font-semibold">{s}</span>
              {i < arr.length - 1 && <span className="hidden md:inline">→</span>}
              </div>
            ))}
          </div>
          <Link to="/blood-tests" className="inline-block mt-8 bg-white text-brand-blue font-bold px-6 py-3 rounded-xl hover:bg-brand-light transition">Book a Blood Test</Link>
        </div>
      </section>

      {/* Emergency strip */}
      <section className="max-w-7xl mx-auto px-4 py-16">
        <div className="card border-red-200 bg-red-50/50 flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <h3 className="text-xl font-bold text-red-700">Emergency? Accident occurred?</h3>
            <p className="text-sm text-slate-600 mt-1">Use our separate accident reporting module to alert hospital emergency staff. For life-threatening emergencies call <b>108</b> immediately.</p>
          </div>
          <Link to="/emergency" className="btn-danger whitespace-nowrap">Report Emergency</Link>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="bg-slate-50 py-16">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="section-title">Contact Us</h2>
          <p className="text-slate-600 mt-3">SMARTCARE Multi-Specialty Hospital, Indiranagar, Bengaluru 560038<br />Phone: 080-4000-1234 &nbsp;|&nbsp; Email: help@smartcare.com</p>
          <p className="text-xs text-slate-400 mt-4">SMARTCARE is a demonstration project. It does not provide real medical advice or emergency dispatch.</p>
        </div>
      </section>
    </div>
  );
}
