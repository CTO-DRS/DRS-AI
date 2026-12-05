import { NavLink } from 'react-router-dom';
import { Home, FolderGit2, Wrench, MoreHorizontal, Sparkles } from 'lucide-react';
import { useT } from '@/i18n';

/** Mobile bottom nav (reference design): home, workspace, glowing center chat
 * action, tools, and a "more" button that opens the sidebar drawer. */
export default function MobileNav({ onMenu }: { onMenu: () => void }) {
  const t = useT();
  const items = [
    { path: '/chat', icon: Home, labelKey: 'nav.home' },
    { path: '/workspace', icon: FolderGit2, labelKey: 'nav.workspace' },
  ];
  const items2 = [
    { path: '/agents', icon: Wrench, labelKey: 'nav.agents' },
  ];
  const cls = ({ isActive }: { isActive: boolean }) =>
    `flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] ${isActive ? 'text-violet-300' : 'text-muted-foreground'}`;
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-violet-500/20 bg-background/90 backdrop-blur-lg">
      <div className="relative flex items-end justify-around px-2 pb-1">
        {items.map((it) => (
          <NavLink key={it.path} to={it.path} className={cls}>
            <it.icon className="w-5 h-5" />
            {t(it.labelKey)}
          </NavLink>
        ))}
        <NavLink to="/chat" className="-mt-6 flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 via-fuchsia-500/90 to-cyan-400/90 shadow-[0_0_24px_-8px_rgba(139,92,246,0.5)] border border-white/20">
          <Sparkles className="w-6 h-6 text-white" />
        </NavLink>
        {items2.map((it) => (
          <NavLink key={it.path} to={it.path} className={cls}>
            <it.icon className="w-5 h-5" />
            {t(it.labelKey)}
          </NavLink>
        ))}
        <button onClick={onMenu} className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] text-muted-foreground">
          <MoreHorizontal className="w-5 h-5" />
          {t('nav.more')}
        </button>
      </div>
    </nav>
  );
}
