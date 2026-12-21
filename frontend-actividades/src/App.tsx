import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AuthProvider } from '@/hooks/useAuth';
import { AppShell } from '@/components/layout/AppShell';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { GuestRoute, ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ActivitiesPage } from '@/pages/ActivitiesPage';
import { NewActivityPage } from '@/pages/NewActivityPage';
import { ActivityDetailPage } from '@/pages/ActivityDetailPage';
import { CalendarPage } from '@/pages/CalendarPage';
import { TasksPage } from '@/pages/TasksPage';
import { ApprovalsPage } from '@/pages/ApprovalsPage';
import { TeamsPage } from '@/pages/TeamsPage';
import { UsersPage } from '@/pages/UsersPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { AuditPage } from '@/pages/AuditPage';
import { PublicAgendaPage } from '@/pages/PublicAgendaPage';
import { PublicDetailPage } from '@/pages/PublicDetailPage';
import { TournamentsPage } from '@/pages/tournaments/TournamentsPage';
import { TournamentFormPage } from '@/pages/tournaments/TournamentFormPage';
import { TournamentDetailPage } from '@/pages/tournaments/TournamentDetailPage';
import { TournamentEventDetailPage, TournamentEventsPage } from '@/pages/tournaments/TournamentEventsPages';
import { PublicTournamentsPage } from '@/pages/tournaments/PublicTournamentsPage';
import { PublicTournamentPage } from '@/pages/tournaments/PublicTournamentPage';
import { ProjectionPage } from '@/pages/tournaments/ProjectionPage';

function LegacyPublicDetailRedirect() {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={id ? `/evento/${id}` : '/'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* Agenda pública = home del subdominio */}
        <Route element={<PublicLayout />}>
          <Route index element={<PublicAgendaPage />} />
          <Route path="evento/:id" element={<PublicDetailPage />} />
          <Route path="torneos" element={<PublicTournamentsPage />} />
          <Route path="torneos/:slug" element={<PublicTournamentPage />} />
          {/* Enlace corto del torneo: /t/2056 */}
          <Route path="t/:slug" element={<PublicTournamentPage />} />
        </Route>

        {/* Proyección: pantalla completa, sin layout ni login */}
        <Route path="torneos/:slug/proyeccion" element={<ProjectionPage />} />
        {/* Enlace corto para ver en vivo: /v/2056 */}
        <Route path="v/:slug" element={<ProjectionPage />} />

        {/* Compatibilidad con links viejos /public */}
        <Route path="public" element={<Navigate to="/" replace />} />
        <Route path="public/:id" element={<LegacyPublicDetailRedirect />} />

        <Route element={<GuestRoute />}>
          <Route path="login" element={<LoginPage />} />
        </Route>

        {/* Panel del comité */}
        <Route path="app" element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="actividades" element={<ActivitiesPage />} />
            <Route path="actividades/nueva" element={<NewActivityPage />} />
            <Route path="actividades/:id" element={<ActivityDetailPage />} />
            <Route path="calendario" element={<CalendarPage />} />
            <Route path="tareas" element={<TasksPage />} />
            <Route path="aprobaciones" element={<ApprovalsPage />} />
            <Route path="equipos" element={<TeamsPage />} />
            <Route path="usuarios" element={<UsersPage />} />
            <Route path="historial" element={<AuditPage />} />
            <Route path="torneos" element={<TournamentsPage />} />
            <Route path="torneos/nuevo" element={<TournamentFormPage />} />
            <Route path="torneos/jornadas" element={<TournamentEventsPage />} />
            <Route path="torneos/jornadas/:id" element={<TournamentEventDetailPage />} />
            <Route path="torneos/:id" element={<TournamentDetailPage />} />
            <Route path="torneos/:id/editar" element={<TournamentFormPage />} />
            <Route path="configuracion" element={<SettingsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
