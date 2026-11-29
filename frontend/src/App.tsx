import { Routes, Route } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { AuthProvider } from '@/hooks/useAuth';
import HomePage from '@/pages/HomePage';
import RegisterPage from '@/pages/RegisterPage';
import SuccessPage from '@/pages/SuccessPage';
import CredentialPage from '@/pages/CredentialPage';
import LoginPage from '@/pages/admin/LoginPage';
import DashboardPage from '@/pages/admin/DashboardPage';
import UsuariosPage from '@/pages/admin/UsuariosPage';
import CheckInPage from '@/pages/admin/CheckInPage';
import AttendanceTodayPage from '@/pages/admin/AttendanceTodayPage';
import UsersPage from '@/pages/admin/UsersPage';
import FieldsPage from '@/pages/admin/FieldsPage';
import StakesPage from '@/pages/admin/StakesPage';
import DevConsolePage from '@/pages/admin/DevConsolePage';
import SocialPostsPage from '@/pages/admin/SocialPostsPage';
import EventsPage from '@/pages/admin/EventsPage';
import RaffleTicketsPage from '@/pages/admin/RaffleTicketsPage';
import WalletPassesPage from '@/pages/admin/WalletPassesPage';
import ParticipaYaPage from '@/pages/admin/ParticipaYaPage';
import DataTransferPage from '@/pages/admin/DataTransferPage';
import RaffleLookupPage from '@/pages/RaffleLookupPage';

export default function App() {
  return (
    <AuthProvider>
      <AnimatePresence mode="wait">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/register/success" element={<SuccessPage />} />
          <Route path="/credential" element={<CredentialPage />} />
          <Route path="/boletos" element={<RaffleLookupPage />} />
          <Route path="/admin/login" element={<LoginPage />} />
          <Route path="/admin" element={<DashboardPage />} />
          <Route path="/admin/usuarios" element={<UsuariosPage />} />
          <Route path="/admin/participants" element={<UsuariosPage />} />
          <Route path="/admin/check-in" element={<CheckInPage />} />
          <Route path="/admin/attendance-today" element={<AttendanceTodayPage />} />
          <Route path="/admin/boletos" element={<RaffleTicketsPage />} />
          <Route path="/admin/pases" element={<WalletPassesPage />} />
          <Route path="/admin/participa-ya" element={<ParticipaYaPage />} />
          <Route path="/admin/users" element={<UsersPage />} />
          <Route path="/admin/data-transfer" element={<DataTransferPage />} />
          <Route path="/admin/fields" element={<FieldsPage />} />
          <Route path="/admin/events" element={<EventsPage />} />
          <Route path="/admin/redes" element={<SocialPostsPage />} />
          <Route path="/admin/stakes" element={<StakesPage />} />
          <Route path="/admin/dev" element={<DevConsolePage />} />
        </Routes>
      </AnimatePresence>
    </AuthProvider>
  );
}
