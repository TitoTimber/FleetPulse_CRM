import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { Skeleton } from './components/ui';
import { useAuth } from './context/AuthContext';
import Accounts from './pages/Accounts';
import AuthPage from './pages/auth/AuthPage';
import Contacts from './pages/Contacts';
import Dashboard from './pages/Dashboard';
import Leads from './pages/Leads';
import Notes from './pages/Notes';
import Pipeline from './pages/Pipeline';
import Projects from './pages/Projects';
import Settings from './pages/Settings';
import Tasks from './pages/Tasks';

const FullscreenLoader = () => (
  <div className="min-h-screen bg-[var(--bg-app)] flex items-center justify-center p-6">
    <div className="fp-card w-full max-w-sm p-6 space-y-3">
      <Skeleton className="h-6 w-36" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  </div>
);

export default function App() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <FullscreenLoader />;
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/" replace /> : <AuthPage />}
      />

      <Route
        element={isAuthenticated ? <AppLayout /> : <Navigate to="/login" replace />}
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/pipeline" element={<Pipeline />} />
        <Route path="/leads" element={<Leads />} />
        <Route path="/contacts" element={<Contacts />} />
        <Route path="/accounts" element={<Accounts />} />
        <Route path="/notes" element={<Notes />} />
        <Route path="/tasks" element={<Tasks />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/settings" element={<Settings />} />
      </Route>

      <Route path="*" element={<Navigate to={isAuthenticated ? '/' : '/login'} replace />} />
    </Routes>
  );
}
