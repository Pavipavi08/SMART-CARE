import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth, dashboardPath } from './context/AuthContext';
import { Layout, EmergencyFab } from './components/Layout';
import { AIChat } from './components/AIChat';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Doctors from './pages/Doctors';
import BookAppointment from './pages/BookAppointment';
import BloodTests from './pages/BloodTests';
import Pharmacy from './pages/Pharmacy';
import NurseServices from './pages/NurseServices';
import BloodDonation from './pages/BloodDonation';
import Emergency from './pages/Emergency';
import Assistant from './pages/Assistant';
import PatientDashboard from './pages/PatientDashboard';
import DoctorDashboard from './pages/DoctorDashboard';
import NurseDashboard from './pages/NurseDashboard';
import LabDashboard from './pages/LabDashboard';
import DonorDashboard from './pages/DonorDashboard';
import AdminDashboard from './pages/AdminDashboard';
import ConsultAfterReport from './pages/ConsultAfterReport';
import VideoRoom from './pages/VideoRoom';
import ReportView from './pages/ReportView';
import { Spinner } from './components/ui';

function Protected({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-16"><Spinner label="Loading…" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={dashboardPath(user.role)} replace />;
  return children;
}

function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-16"><Spinner /></div>;
  if (user) return <Navigate to={dashboardPath(user.role)} replace />;
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/about" element={<Landing />} />
      <Route path="/doctors" element={<Doctors />} />
      <Route path="/book" element={<BookAppointment />} />
      <Route path="/blood-tests" element={<BloodTests />} />
      <Route path="/pharmacy" element={<Pharmacy />} />
      <Route path="/nurse" element={<NurseServices />} />
      <Route path="/donation" element={<BloodDonation />} />
      <Route path="/emergency" element={<Emergency />} />
      <Route path="/assistant" element={<Assistant />} />
      <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
      <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
      <Route path="/forgot-password" element={<PublicOnly><ForgotPassword /></PublicOnly>} />
      <Route path="/reset-password" element={<PublicOnly><ResetPassword /></PublicOnly>} />

      <Route path="/dashboard/patient" element={<Protected roles={['patient']}><PatientDashboard /></Protected>} />
      <Route path="/dashboard/doctor" element={<Protected roles={['doctor']}><DoctorDashboard /></Protected>} />
      <Route path="/dashboard/nurse" element={<Protected roles={['nurse']}><NurseDashboard /></Protected>} />
      <Route path="/dashboard/lab" element={<Protected roles={['lab_technician','admin']}><LabDashboard /></Protected>} />
      <Route path="/dashboard/donor" element={<Protected roles={['blood_donor']}><DonorDashboard /></Protected>} />
      <Route path="/dashboard/admin" element={<Protected roles={['admin']}><AdminDashboard /></Protected>} />

      <Route path="/consult-after-report" element={<Protected roles={['patient']}><ConsultAfterReport /></Protected>} />
      <Route path="/consult/:id" element={<Protected roles={['patient','doctor','admin']}><VideoRoom /></Protected>} />
      <Route path="/report/:token" element={<ReportView />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <Layout>
          <AppRoutes />
        </Layout>
        <EmergencyFab />
        <AIChat />
      </AuthProvider>
    </BrowserRouter>
  );
}
