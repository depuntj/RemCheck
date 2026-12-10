import {
  CalendarDays,
  Camera,
  FilePenLine,
  History,
  LayoutDashboard,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { cn } from 'cn';
import { isAdmin } from '@remcheck/contracts/roles';
import { useAuth } from '@/lib/auth';

interface Tab {
  to: string;
  label: string;
  icon: LucideIcon;
}

const TABS: Tab[] = [
  { to: '/absen', label: 'Absen', icon: Camera },
  { to: '/riwayat', label: 'Riwayat', icon: History },
  { to: '/koreksi', label: 'Koreksi', icon: FilePenLine },
  { to: '/cuti', label: 'Cuti', icon: CalendarDays },
  { to: '/profil', label: 'Profil', icon: UserRound },
];

const ADMIN_TAB: Tab = { to: '/admin', label: 'Admin', icon: LayoutDashboard };

/** Phone-first shell: the page owns the screen, a dark tab bar sits under it. */
export function EmployeeLayout() {
  const { user } = useAuth();
  const tabs = user && isAdmin(user.role) ? [...TABS, ADMIN_TAB] : TABS;

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </main>
      <nav
        aria-label="Menu karyawan"
        className="sticky bottom-0 z-20 bg-ink pb-[env(safe-area-inset-bottom)] text-ink-foreground"
      >
        <ul className="mx-auto flex max-w-lg">
          {tabs.map((tab) => (
            <li key={tab.to} className="flex-1">
              <NavLink
                to={tab.to}
                className={({ isActive }) =>
                  cn(
                    'flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors',
                    'focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none focus-visible:ring-inset',
                    isActive ? 'text-ink-foreground' : 'text-ink-muted hover:text-ink-foreground',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <tab.icon
                      className="size-5.5"
                      strokeWidth={isActive ? 2.5 : 1.75}
                      aria-hidden
                    />
                    {tab.label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
