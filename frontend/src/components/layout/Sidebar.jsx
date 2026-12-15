import { NavLink } from 'react-router-dom';
import {
  Building2,
  CheckSquare,
  Contact2,
  FolderKanban,
  Kanban,
  LayoutDashboard,
  Settings,
  StickyNote,
  Users,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/pipeline', label: 'Pipeline', icon: Kanban },
  { to: '/leads', label: 'Leads', icon: Users },
  { to: '/contacts', label: 'Contacts', icon: Contact2 },
  { to: '/accounts', label: 'Accounts', icon: Building2 },
  { to: '/notes', label: 'Notes', icon: StickyNote },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const Sidebar = ({ mobileOpen, onCloseMobile }) => {
  const linkClass = ({ isActive }) =>
    `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm'
        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <>
      {/* Desktop slim icon rail with hover tooltips */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:flex fixed left-0 top-0 bottom-0 z-30 w-16 flex-col items-center border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] py-4"
      >
        <NavLink
          to="/"
          className="mb-6 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] font-bold text-sm shadow-sm"
          title="FleetPulse CRM"
        >
          FP
        </NavLink>

        <nav className="flex flex-1 flex-col items-center gap-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                aria-label={item.label}
                className={({ isActive }) =>
                  `group relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                    isActive
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 dark:bg-slate-800">
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </nav>
      </aside>

      {/* Mobile slide-in navigation drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden bg-slate-950/50 backdrop-blur-xs"
          onClick={onCloseMobile}
        >
          <aside
            aria-label="Mobile navigation"
            className="flex h-full w-64 flex-col bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] font-bold text-sm">
                  FP
                </div>
                <span className="font-semibold text-[var(--text-primary)]">FleetPulse CRM</span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onCloseMobile}
                    className={linkClass}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        </div>
      )}
    </>
  );
};
