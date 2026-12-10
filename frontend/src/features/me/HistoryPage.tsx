import { ChevronLeft, ChevronRight, FilePenLine } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { AttendanceDto } from '@remcheck/contracts';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { messageFor } from '@/lib/errors';
import {
  addDays,
  formatDuration,
  formatMonth,
  formatWibDate,
  formatWibTime,
  monthRange,
  wibDate,
} from '@/lib/wib';
import { CORRECTION_WINDOW_DAYS, CorrectionDialog, isCorrectable } from './CorrectionDialog';
import { useHistory, useMyCorrections } from './queries';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

const weekdayShort = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', weekday: 'short' });

function DayRow({
  record,
  correctable,
  correctionPending,
  onCorrect,
}: {
  record: AttendanceDto;
  correctable: boolean;
  correctionPending: boolean;
  onCorrect(): void;
}) {
  const date = new Date(`${record.workDate}T00:00:00Z`);
  return (
    <li
      aria-label={formatWibDate(record.workDate)}
      className="grid grid-cols-[3rem_1fr_auto] items-center gap-x-3 border-b py-4 pr-3 pl-4 last:border-b-0 sm:gap-x-4 sm:px-5"
    >
      <div className="text-center" aria-hidden>
        <p className="text-xs font-medium text-muted-foreground uppercase">
          {weekdayShort.format(date)}
        </p>
        <p className="font-display text-2xl font-semibold tabular">{date.getUTCDate()}</p>
      </div>
      <div className="min-w-0 space-y-1.5">
        <p className="flex flex-wrap items-baseline gap-x-2 font-semibold tabular">
          <span className="whitespace-nowrap">
            {formatWibTime(record.checkIn.at)} –{' '}
            {record.checkOut ? formatWibTime(record.checkOut.at) : '—'}
          </span>
          {record.workedMinutes !== null && record.checkOut && (
            <span className="text-sm font-normal whitespace-nowrap text-muted-foreground">
              {formatDuration(record.workedMinutes)}
            </span>
          )}
        </p>
        <StatusBadge
          status={record.status}
          dayType={record.dayType}
          locationMissing={!record.hasLocation.checkIn}
        />
      </div>
      <div className="max-w-24 text-right sm:max-w-none">
        {correctionPending ? (
          <span className="text-xs font-medium text-muted-foreground">Koreksi menunggu</span>
        ) : (
          correctable && (
            <Button
              variant="ghost"
              size="sm"
              aria-label="Ajukan koreksi"
              className="text-muted-foreground hover:text-foreground"
              onClick={onCorrect}
            >
              <FilePenLine aria-hidden />
              <span className="hidden sm:inline">Koreksi</span>
            </Button>
          )
        )}
      </div>
    </li>
  );
}

function MonthSummary({ month, records }: { month: string; records: AttendanceDto[] }) {
  const count = (pick: (record: AttendanceDto) => boolean) => `${records.filter(pick).length} hari`;
  const worked = records.reduce((total, record) => total + (record.workedMinutes ?? 0), 0);
  const rows: [string, string][] = [
    ['Hadir', `${records.length} hari`],
    ['Terlambat', count((r) => r.status.late)],
    ['Kurang jam', count((r) => r.status.shortHours === true)],
    ['Belum absen pulang', count((r) => r.status.missingCheckout)],
    ['Total jam kerja', formatDuration(worked)],
  ];
  const headingId = `summary-${month}`;
  return (
    <section aria-labelledby={headingId} className="lg:sticky lg:top-10">
      <h2 id={headingId} className="text-sm font-semibold">
        Ringkasan {formatMonth(month)}
      </h2>
      <dl className="mt-3 rounded-xl border bg-card text-sm">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-baseline justify-between gap-4 border-b px-5 py-3 last:border-b-0"
          >
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-semibold tabular">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function HistoryPage() {
  const today = wibDate(new Date());
  const currentMonth = today.slice(0, 7);
  const [params, setParams] = useSearchParams();
  const requested = params.get('bulan');
  const month =
    requested && MONTH.test(requested) && requested <= currentMonth ? requested : currentMonth;
  const { from, to } = monthRange(month);
  const history = useHistory(from, to);
  const corrections = useMyCorrections();
  const [correcting, setCorrecting] = useState<AttendanceDto | null>(null);

  const pendingFor = useMemo(
    () =>
      new Set(
        (corrections.data ?? []).filter((c) => c.status === 'PENDING').map((c) => c.attendanceId),
      ),
    [corrections.data],
  );
  const records = useMemo(
    () => [...(history.data ?? [])].sort((a, b) => b.workDate.localeCompare(a.workDate)),
    [history.data],
  );

  const goTo = (next: string) =>
    setParams(next === currentMonth ? {} : { bulan: next }, { replace: true });

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-10 lg:max-w-5xl lg:px-10">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">{formatMonth(month)}</h1>
        <div className="flex gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Bulan sebelumnya"
            onClick={() => goTo(addDays(from, -1).slice(0, 7))}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Bulan berikutnya"
            disabled={month >= currentMonth}
            onClick={() => goTo(addDays(to, 1).slice(0, 7))}
          >
            <ChevronRight />
          </Button>
        </div>
      </header>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-10">
        <div>
          <section
            aria-busy={history.isPending}
            className="overflow-hidden rounded-xl border bg-card"
          >
            {history.isPending && (
              <ul aria-label="Memuat">
                {Array.from({ length: 5 }, (_, i) => (
                  <li key={i} className="flex gap-4 border-b px-5 py-4 last:border-b-0">
                    <Skeleton className="h-11 w-12" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-5 w-48" />
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {history.isError && (
              <div className="px-5 py-12 text-center">
                <p role="alert" className="text-sm text-missing">
                  {messageFor(history.error instanceof ApiError ? history.error.code : 'INTERNAL')}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => void history.refetch()}
                >
                  Coba lagi
                </Button>
              </div>
            )}

            {history.isSuccess && records.length === 0 && (
              <p className="px-5 py-12 text-center text-sm text-muted-foreground">
                Belum ada absensi di {formatMonth(month)}.
              </p>
            )}

            {records.length > 0 && (
              <ul aria-label={`Absensi ${formatMonth(month)}`}>
                {records.map((record) => (
                  <DayRow
                    key={record.id}
                    record={record}
                    correctable={isCorrectable(record.workDate)}
                    correctionPending={pendingFor.has(record.id)}
                    onCorrect={() => setCorrecting(record)}
                  />
                ))}
              </ul>
            )}
          </section>

          <p className="mt-4 text-sm text-muted-foreground">
            Koreksi bisa diajukan untuk absensi {CORRECTION_WINDOW_DAYS} hari terakhir.
          </p>
        </div>
        {history.isSuccess && <MonthSummary month={month} records={records} />}
      </div>

      <CorrectionDialog record={correcting} onClose={() => setCorrecting(null)} />
    </div>
  );
}
