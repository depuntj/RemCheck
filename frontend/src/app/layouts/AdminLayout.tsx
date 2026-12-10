import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  Camera,
  ClipboardCheck,
  Contact,
  Clock4,
  FileSpreadsheet,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  ScrollText,
  Users,
  BriefcaseBusiness,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { cn } from 'cn';
import type { Role } from '@remcheck/contracts';
import { ROLE_LABEL } from '@/lib/roles';
import { Button } from '@/components/ui/button';
import { SongketBand, Wordmark } from '@/components/Wordmark';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { usePendingLeave } from '@/features/leave/queries';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  roles?: readonly Role[];
  badge?: 'corrections' | 'leave';
}

const NAV: { heading?: string; items: NavItem[] }[] = [
  {
    items: [
      { to: '/admin', label: 'Ringkasan', icon: LayoutDashboard, end: true },
      { to: '/admin/data-karyawan', label: 'Data karyawan', icon: Contact },
      { to: '/admin/absensi', label: 'Absensi', icon: ListChecks },
      {
        to: '/admin/persetujuan',
        label: 'Persetujuan',
        icon: ClipboardCheck,
        badge: 'corrections',
      },
      { to: '/admin/cuti', label: 'Cuti', icon: CalendarDays, badge: 'leave' },
      { to: '/admin/lembur', label: 'Lembur', icon: Clock4 },
      { to: '/admin/laporan', label: 'Laporan tahunan', icon: FileSpreadsheet },
    ],
  },
  {
    heading: 'Data induk',
    items: [
      { to: '/admin/karyawan', label: 'Karyawan', icon: Users },
      { to: '/admin/departemen', label: 'Departemen', icon: Building2 },
      { to: '/admin/jabatan', label: 'Jabatan', icon: BriefcaseBusiness },
      { to: '/admin/jadwal', label: 'Jadwal kerja', icon: CalendarClock },
      { to: '/admin/hari-libur', label: 'Hari libur', icon: CalendarX2 },
      { to: '/admin/akun', label: 'Akun', icon: KeyRound, roles: ['IT_ADMIN'] },
      { to: '/admin/log-audit', label: 'Log audit', icon: ScrollText, roles: ['IT_ADMIN'] },
    ],
  },
];

function usePendingCorrections() {
  return useQuery({
    queryKey: ['corrections', 'pending-count'],
    queryFn: () => api<{ count: number }>('/corrections/pending-count'),
    refetchInterval: 60_000,
    select: (data) => data.count,
  });
}

function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const { data: corrections = 0 } = usePendingCorrections();
  // Only HR decides leave, so only HR is shown a count to act on.
  const { data: leave = 0 } = usePendingLeave(user?.role === 'HR_ADMIN');
  if (!user) return null;
  const waiting = { corrections, leave };

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-5 pt-6 pb-5">
        <Wordmark className="text-primary" />
        <SongketBand className="mt-4 opacity-70 [--band:var(--gold-ink)]" />
      </div>

      <nav aria-label="Menu admin" className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
        {NAV.map((group, index) => (
          <div key={group.heading ?? index}>
            {group.heading && (
              <h2 className="mb-1 px-3 text-xs font-medium text-muted-foreground">
                {group.heading}
              </h2>
            )}
            <ul className="space-y-0.5">
              {group.items
                .filter((item) => !item.roles || item.roles.includes(user.role))
                .map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          'flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                          'focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none',
                          isActive
                            ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                            : 'text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground',
                        )
                      }
                    >
                      <item.icon className="size-4.5" aria-hidden />
                      <span className="flex-1">{item.label}</span>
                      {item.badge && waiting[item.badge] > 0 && (
                        <>
                          <span
                            aria-hidden
                            className="grid min-w-6 place-items-center rounded-full bg-gold px-1.5 text-xs font-semibold text-ink tabular"
                          >
                            {waiting[item.badge]}
                          </span>
                          <span className="sr-only">, {waiting[item.badge]} menunggu</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="space-y-1 border-t border-sidebar-border p-3">
        <NavLink
          to="/absen"
          onClick={onNavigate}
          className="flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
        >
          <Camera className="size-4.5" aria-hidden />
          Absen saya
        </NavLink>
        <div className="flex items-center gap-3 rounded-lg px-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.fullName}</p>
            <p className="text-xs text-muted-foreground">{ROLE_LABEL[user.role]}</p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => void logout()}
            className="text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
            aria-label="Keluar"
          >
            <LogOut />
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AdminLayout() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:block">
        <AdminNav />
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-sidebar-border bg-sidebar px-3 text-sidebar-foreground lg:hidden">
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="hover:bg-sidebar-accent hover:text-sidebar-foreground"
              aria-label="Buka menu"
            >
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            className="w-72 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground"
          >
            <SheetTitle className="sr-only">Menu admin</SheetTitle>
            <AdminNav onNavigate={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>
        <Wordmark className="text-xl text-primary" />
      </header>

      <main className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
