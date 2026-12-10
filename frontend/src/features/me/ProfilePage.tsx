import { ChevronRight, KeyRound, LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { latestOnTimeStart } from '@remcheck/contracts/schedule';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/roles';
import { minutesToHHmm } from '@/lib/wib';
import { useToday } from './queries';

const clock = (minutes: number) => minutesToHHmm(minutes).replace(':', '.');

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b px-5 py-3.5 last:border-b-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

export function ProfilePage() {
  const { user, logout } = useAuth();
  const today = useToday();
  const navigate = useNavigate();
  if (!user) return null;

  const signOut = async () => {
    await logout();
    navigate('/masuk', { replace: true });
  };

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-6 sm:px-6 sm:py-10 lg:max-w-5xl lg:px-10 lg:[&>*]:max-w-lg">
      <header className="flex items-center gap-4">
        <span
          aria-hidden
          className="grid size-16 shrink-0 place-items-center rounded-full bg-ink font-display text-2xl font-semibold text-gold ring-1 ring-gold/40 ring-offset-2 ring-offset-background"
        >
          {initials(user.fullName)}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-semibold tracking-tight">{user.fullName}</h1>
          <p className="mt-0.5 truncate text-muted-foreground">
            {ROLE_LABEL[user.role]} · {user.email}
          </p>
        </div>
      </header>

      <h2 className="mt-8 mb-2 px-1 text-sm font-semibold">Jadwal kerja</h2>
      <dl className="rounded-xl border bg-card" aria-busy={today.isPending}>
        {today.isPending && (
          <div className="space-y-3 p-5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        )}
        {today.isError && (
          <p className="px-5 py-4 text-sm text-muted-foreground">Jadwal belum bisa dimuat.</p>
        )}
        {today.data && (
          <>
            <Row label="Jadwal">{today.data.scheduleName ?? 'Jadwal khusus'}</Row>
            <Row label="Jendela kerja">
              <span className="tabular">
                {clock(today.data.schedule.windowStart)}–{clock(today.data.schedule.windowEnd)}
              </span>
            </Row>
            <Row label="Minimal jam kerja">
              <span className="tabular">{today.data.schedule.minWorkMinutes / 60} jam</span>
            </Row>
            <Row label="Paling lambat masuk">
              <span className="tabular">{clock(latestOnTimeStart(today.data.schedule))}</span>
            </Row>
            <Row label="Lokasi saat absen">
              {today.data.locationRequired ? 'Wajib' : 'Opsional'}
            </Row>
          </>
        )}
      </dl>
      <p className="mt-2 px-1 text-sm text-muted-foreground">
        Perubahan jadwal diatur oleh admin HR.
      </p>

      <h2 className="mt-8 mb-2 px-1 text-sm font-semibold">Akun</h2>
      <div className="overflow-hidden rounded-xl border bg-card">
        <Link
          to="/ganti-password"
          className="flex items-center gap-3 px-5 py-3.5 font-medium hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
        >
          <KeyRound className="size-4.5 text-muted-foreground" aria-hidden />
          <span className="flex-1">Ganti kata sandi</span>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
        </Link>
      </div>

      <Button variant="outline" size="lg" className="mt-6 w-full" onClick={() => void signOut()}>
        <LogOut aria-hidden />
        Keluar
      </Button>
    </div>
  );
}
