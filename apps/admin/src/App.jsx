import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';
import Layout from './components/Layout';
import Login from './pages/Login';
import NoAccess from './pages/NoAccess';
import BoardPage from './pages/BoardPage';
import AnalyticsPage from './pages/AnalyticsPage';
import AdsPage from './pages/AdsPage';
import CreativesPage from './pages/CreativesPage';
import ConnectionsPage from './pages/ConnectionsPage';
import ReportPage from './pages/ReportPage';
import JournalPage from './pages/JournalPage';
import SitesPage from './pages/SitesPage';
import ProductsPage from './pages/ProductsPage';
import SettingsPage from './pages/SettingsPage';
import LaunchPage from './pages/LaunchPage';
import HistoryPage from './pages/HistoryPage';
import LinksPage from './pages/LinksPage';
import ShareOpenPage from './pages/ShareOpenPage';

function ProtectedShell({ children }) {
  const { isLoading, isAuthenticated, projects } = useAuthStore();
  if (isLoading) return <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">Завантаження…</div>;
  if (!isAuthenticated) return <Login />;
  if (projects.length === 0) return <NoAccess />;
  return children;
}

export default function App() {
  const fetchMe = useAuthStore((s) => s.fetchMe);
  useEffect(() => { fetchMe(); }, [fetchMe]);
  return (
    <BrowserRouter>
      <ProtectedShell>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<BoardPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/creatives" element={<CreativesPage />} />
            <Route path="/launch" element={<LaunchPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/ads" element={<AdsPage />} />
            <Route path="/sites" element={<SitesPage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/links" element={<LinksPage />} />
            <Route path="/b/:token" element={<ShareOpenPage />} />
            <Route path="/connections" element={<ConnectionsPage />} />
            <Route path="/report" element={<ReportPage />} />
            <Route path="/journal" element={<JournalPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </ProtectedShell>
    </BrowserRouter>
  );
}
