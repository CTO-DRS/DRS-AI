import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import { useAuth } from '@/contexts/AuthContext';
import { useLiveEvents } from '@/hooks/useLiveEvents';

export default function Layout() {
  const { isAuthenticated } = useAuth();
  // Real-time orchestrator events (approvals, team runs, plans) via the
  // gateway WS hub — toasts + DOM re-broadcast for interested pages.
  useLiveEvents(isAuthenticated);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);

  return (
    <div className="flex h-dvh bg-background">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header onMenu={() => setMenuOpen(true)} />
        <main className="flex-1 overflow-auto p-3 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
