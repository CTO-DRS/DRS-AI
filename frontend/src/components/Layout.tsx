import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import MobileNav from './MobileNav';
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
  // Close the drawer on navigation (render-phase adjust: React-recommended
  // alternative to setState inside an effect).
  const [prevPath, setPrevPath] = useState(location.pathname);
  if (location.pathname !== prevPath) {
    setPrevPath(location.pathname);
    setMenuOpen(false);
  }

  return (
    <div className="flex h-dvh bg-background">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header onMenu={() => setMenuOpen(true)} />
        <main className="flex-1 overflow-auto p-3 md:p-6 pb-20 md:pb-6">
          <Outlet />
        </main>
        <MobileNav onMenu={() => setMenuOpen(true)} />
      </div>
    </div>
  );
}
