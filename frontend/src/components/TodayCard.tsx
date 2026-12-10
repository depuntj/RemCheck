import { LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LeaveType, TodayView } from '@remcheck/contracts';
import { latestOnTimeStart } from '@remcheck/contracts/schedule';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/StatusBadge';
import { SongketBand } from '@/components/Wordmark';
import { formatLeaveRange } from '@/features/leave/labels';
import { formatDuration, formatWibDate, formatWibTime, minutesToHHmm } from '@/lib/wib';

export type TodayAction = 'check-in' | 'check-out';

const LEAVE_HEADLINE: Record<LeaveType, string> = {
  ANNUAL: 'Sedang cuti tahunan',
  SICK: 'Sedang izin sakit',
  PERSONAL: 'Sedang izin',
};

const clock = (minutes: number) => minutesToHHmm(minutes).replace(':', '.');

const minutesBetween = (from: string, to: Date) =>
  Math.max(0, Math.floor((to.getTime() - new Date(from).getTime()) / 60_000));

function useMinuteClock(fixed?: Date): Date {
  const [now, setNow] = useState(() => fixed ?? new Date());
  useEffect(() => {
    if (fixed) return;
    const timer = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(timer);
  }, [fixed]);
  return fixed ?? now;
}

/** Minute of the WIB day for an instant. */
function wibMinute(iso: string): number {
  const [h, m] = formatWibTime(iso).split('.').map(Number);
  return h * 60 + m;
}

/** What checking in right now means for the day, before anyone has. */
function deadlineCopy(schedule: TodayView['schedule'], minute: number): string {
  const latest = clock(latestOnTimeStart(schedule));
  if (minute <= latestOnTimeStart(schedule))
    return `Paling lambat masuk ${latest} agar tepat waktu.`;
  if (minute < schedule.windowEnd)
    return `Sudah lewat ${latest}: absen sekarang tercatat terlambat.`;
  return `Jendela kerja tutup pukul ${clock(schedule.windowEnd)}. Absen sekarang tercatat terlambat dan kurang jam.`;
}

export function TodayCard({
  today,
  onAction,
  now: fixedNow,
  busy = false,
}: {
  today: TodayView;
  onAction(action: TodayAction): void;
  /** Pins the clock; the card ticks on its own when omitted. */
  now?: Date;
  busy?: boolean;
}) {
  const now = useMinuteClock(fixedNow);
  const { schedule, record, state, leave } = today;
  // Check-in is closed on a day of approved leave; the service refuses it too.
  const isOnLeave = leave !== null && state === 'NOT_STARTED';
  const windowLabel = `${clock(schedule.windowStart)}–${clock(schedule.windowEnd)}`;
  const isDayOff = today.dayType !== 'WORKDAY';
  const action: TodayAction | null = isOnLeave
    ? null
    : state === 'NOT_STARTED'
      ? 'check-in'
      : state === 'CHECKED_IN'
        ? 'check-out'
        : null;

  return (
    <section
      aria-label="Absensi hari ini"
      className="dark relative flex flex-1 flex-col bg-background songket-field px-6 pt-10 pb-6 text-foreground lg:px-12 lg:py-14"
    >
      <SongketBand className="absolute inset-x-0 top-0 opacity-70" />
      <div className="flex flex-1 flex-col lg:mx-auto lg:grid lg:w-full lg:max-w-5xl lg:grid-cols-[minmax(0,1fr)_17rem] lg:content-center lg:gap-x-20 lg:gap-y-16">
        <header className="lg:col-start-1">
          <p className="font-semibold">{formatWibDate(today.workDate)}</p>
          <p className="mt-1 text-sm text-muted-foreground tabular">
            {today.scheduleName ?? 'Jadwal khusus'} · {windowLabel}
          </p>
        </header>

        <section
          aria-labelledby="today-schedule"
          className="hidden lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block lg:self-end"
        >
          <h2 id="today-schedule" className="font-display text-lg font-semibold text-gold">
            Jadwal hari ini
          </h2>
          <dl className="mt-3 border-t text-sm">
            {[
              ['Tepat waktu sampai', clock(latestOnTimeStart(schedule))],
              ['Minimal jam kerja', `${schedule.minWorkMinutes / 60} jam`],
              ['Lokasi', today.locationRequired ? 'Wajib' : 'Tidak wajib'],
            ].map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4 border-b py-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-semibold tabular">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="mt-auto pt-12 lg:col-start-1 lg:mt-0 lg:pt-0">
          <p className="flex items-baseline gap-2">
            <time
              dateTime={now.toISOString()}
              className="font-display text-8xl font-medium tracking-tight tabular sm:text-9xl"
            >
              {formatWibTime(now.toISOString())}
            </time>
            <span className="text-lg font-semibold tracking-widest text-gold">WIB</span>
          </p>

          <div className="mt-4 space-y-1.5 text-base">
            {isOnLeave && (
              <>
                <p className="font-semibold">{LEAVE_HEADLINE[leave.type]}</p>
                <p className="text-muted-foreground tabular">
                  {leave.endDate === today.workDate
                    ? 'Hari terakhir cuti.'
                    : `Berlaku sampai ${formatLeaveRange(leave.endDate, leave.endDate)}.`}{' '}
                  Absen ditutup selama cuti.
                </p>
              </>
            )}

            {state === 'NOT_STARTED' && !isOnLeave && (
              <>
                <p className="font-semibold">Belum absen masuk</p>
                {!isDayOff && (
                  <p className="text-muted-foreground tabular">
                    {deadlineCopy(schedule, wibMinute(now.toISOString()))}
                  </p>
                )}
              </>
            )}

            {record && (
              <>
                <p className="flex flex-wrap gap-x-4 gap-y-1 font-semibold tabular">
                  <span>Masuk {formatWibTime(record.checkIn.at)}</span>
                  {record.checkOut && <span>Pulang {formatWibTime(record.checkOut.at)}</span>}
                </p>
                {state === 'CHECKED_IN' ? (
                  <p className="text-muted-foreground tabular">
                    <span className="text-foreground">
                      {formatDuration(minutesBetween(record.checkIn.at, now))} bekerja
                    </span>
                    {!isDayOff && (
                      <>
                        {' · '}boleh pulang mulai{' '}
                        {clock(
                          Math.max(wibMinute(record.checkIn.at), schedule.windowStart) +
                            schedule.minWorkMinutes,
                        )}
                      </>
                    )}
                  </p>
                ) : (
                  <p className="text-muted-foreground tabular">
                    {formatDuration(record.workedMinutes ?? 0)} bekerja
                  </p>
                )}
                <StatusBadge status={record.status} dayType={today.dayType} className="pt-1" />
              </>
            )}

            {isDayOff && !isOnLeave && (
              <p className="pt-1 text-sm text-overtime">
                Hari ini {today.dayType === 'HOLIDAY' ? 'hari libur' : 'akhir pekan'}. Absensi
                dihitung sebagai lembur dan ditinjau HR.
              </p>
            )}
          </div>

          {action && (
            <Button
              size="xl"
              className="mt-8 w-full lg:w-auto lg:min-w-72 lg:px-10"
              disabled={busy}
              onClick={() => onAction(action)}
            >
              {busy && <LoaderCircle className="animate-spin" aria-hidden />}
              {action === 'check-in' ? 'Absen masuk' : 'Absen pulang'}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
