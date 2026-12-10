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
import { SongketBand, Wordmark } from '@/components/Wordmark';
import { useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/roles';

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

/**
 * Phone-first shell: the page owns the screen and a dark tab bar sits under it. From `lg` the
 * same bar becomes a sidebar, so there is one menu in the document at every width.
 */
export function EmployeeLayout() {
  const { user } = useAuth();
  const tabs = user && isAdmin(user.role) ? [...TABS, ADMIN_TAB] : TABS;

  return (
    <div className="flex min-h-dvh flex-col bg-background lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <main className="flex min-h-0 flex-1 flex-col lg:col-start-2 lg:row-start-1 lg:min-h-dvh">
        <Outlet />
      </main>
      <div className="sticky bottom-0 z-20 border-t bg-card pb-[env(safe-area-inset-bottom)] text-foreground shadow-[0_-4px_16px_-12px_oklch(0.3_0.05_20/0.35)] lg:top-0 lg:col-start-1 lg:row-start-1 lg:flex lg:h-dvh lg:flex-col lg:self-start lg:border-t-0 lg:border-r lg:border-sidebar-border lg:bg-sidebar lg:pb-0 lg:shadow-none">
        <div className="hidden shrink-0 px-5 pt-6 pb-5 lg:block">
          <Wordmark className="text-primary" />
          <SongketBand className="mt-4 opacity-70 [--band:var(--gold-ink)]" />
        </div>
        <nav aria-label="Menu karyawan" className="lg:flex-1 lg:overflow-y-auto lg:px-3 lg:py-2">
          <ul className="mx-auto flex max-w-lg lg:max-w-none lg:flex-col lg:gap-0.5">
            {tabs.map((tab) => (
              <li key={tab.to} className="flex-1 lg:flex-none">
                <NavLink
                  to={tab.to}
                  className={({ isActive }) =>
                    cn(
                      'flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors',
                      'lg:h-10 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-sm',
                      'focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none focus-visible:ring-inset',
                      isActive
                        ? 'text-primary lg:bg-sidebar-primary lg:text-sidebar-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground lg:hover:bg-sidebar-accent',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <tab.icon
                        className="size-5.5 lg:size-4.5"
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
        {user && (
          <div className="hidden border-t border-sidebar-border px-6 py-4 lg:block">
            <p className="truncate text-sm font-semibold">{user.fullName}</p>
            <p className="text-xs text-muted-foreground">{ROLE_LABEL[user.role]}</p>
          </div>
        )}
      </div>
    </div>
  );
}
