import { ChevronLeft, ChevronRight, MapPin, Pencil } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import type { DayKind, EmployeeDay, EmployeeDto, YearlyReportRow } from '@remcheck/contracts';
import { cn } from 'cn';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { LEAVE_TYPE_LABEL } from '@/features/leave/labels';
import { useAuth } from '@/lib/auth';
import {
  addDays,
  formatCalendarDate,
  formatDuration,
  formatMonth,
  formatWibTime,
  minutesToHHmm,
  monthRange,
  wibDate,
} from '@/lib/wib';
import { hours, MEASURES, MONTHS, TONE } from '../reports/measures';
import { ErrorPanel, useUrlFilters } from '../shared';
import { LeaveAllowanceDialog } from './LeaveAllowanceDialog';
import { useEmployee, useEmployeeMonth, useEmployeeYear } from './queries';

const YEARS_SHOWN = 5;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

const clock = (minutes: number) => minutesToHHmm(minutes).replace(':', '.');
const weekday = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', weekday: 'short' });
const weekdayOf = (date: string) => weekday.format(new Date(`${date}T00:00:00Z`));

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

const MUTED_KINDS: ReadonlySet<DayKind> = new Set(['WEEKEND', 'NOT_EMPLOYED', 'UPCOMING']);

function dayLabel(day: EmployeeDay, today: string): { label: string; tone: string } | null {
  switch (day.kind) {
    case 'ABSENT':
      return { label: 'Alpa', tone: 'bg-missing/12 text-missing' };
    case 'LEAVE':
      return {
        label: day.leaveType ? LEAVE_TYPE_LABEL[day.leaveType] : 'Cuti',
        tone: 'bg-overtime/12 text-overtime',
      };
    case 'HOLIDAY':
      return { label: day.holiday ?? 'Hari libur', tone: 'bg-gold/20 text-gold-ink' };
    case 'WEEKEND':
      return { label: 'Akhir pekan', tone: 'bg-muted text-muted-foreground' };
    case 'NOT_EMPLOYED':
      return { label: 'Di luar masa kerja', tone: 'bg-muted text-muted-foreground' };
    case 'UPCOMING':
      return day.date === today
        ? { label: 'Belum absen', tone: 'bg-muted text-muted-foreground' }
        : null;
    case 'PRESENT':
      return null;
  }
}

function Profile({ employee, canEditLeave }: { employee: EmployeeDto; canEditLeave: boolean }) {
  const [editing, setEditing] = useState(false);
  const rows: [string, ReactNode][] = [
    ['Email', <span className="break-all">{employee.email}</span>],
    ['Telepon', employee.phone ?? <span className="text-muted-foreground">Belum diisi</span>],
    ['Mulai bekerja', formatCalendarDate(employee.hireDate)],
    [
      'Jadwal',
      <span>
        {employee.scheduleMode === 'CUSTOM' ? 'Kustom' : employee.scheduleName}
        <span className="block text-xs text-muted-foreground tabular">
          {clock(employee.schedule.windowStart)}–{clock(employee.schedule.windowEnd)}, minimal{' '}
          {employee.schedule.minWorkMinutes / 60} jam
        </span>
      </span>,
    ],
    [
      'Lokasi saat absen',
      employee.locationRequired ? (
        <span className="inline-flex items-center gap-1">
          <MapPin className="size-3.5" aria-hidden />
          Wajib
        </span>
      ) : (
        'Opsional'
      ),
    ],
  ];

  return (
    <section aria-labelledby="profile-heading" className="xl:sticky xl:top-10">
      <h2 id="profile-heading" className="mb-2 px-1 text-sm font-semibold">
        Profil
      </h2>
      <dl className="divide-y rounded-xl border bg-card text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-0.5 px-4 py-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div className="flex items-end justify-between gap-3 px-4 py-3">
          <div className="grid gap-0.5">
            <dt className="text-xs text-muted-foreground">Jatah cuti tahunan</dt>
            <dd className="font-display text-2xl font-semibold text-primary tabular">
              {employee.annualLeaveDays}
              <span className="ml-1 font-sans text-sm font-normal text-muted-foreground">hari</span>
            </dd>
          </div>
          {canEditLeave && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil aria-hidden />
              Ubah
            </Button>
          )}
        </div>
      </dl>
      <LeaveAllowanceDialog employee={employee} open={editing} onClose={() => setEditing(false)} />
    </section>
  );
}

function YearTable({
  row,
  year,
  lastMonth,
  selected,
  onSelect,
}: {
  row: YearlyReportRow;
  year: string;
  /** Index of the last month with anything to count. */
  lastMonth: number;
  selected: string;
  onSelect(month: string): void;
}) {
  const cellTone = (value: number, tone?: keyof typeof TONE) =>
    value > 0 && tone ? TONE[tone] : value === 0 ? 'text-muted-foreground' : undefined;

  return (
    <div className="relative overflow-x-auto rounded-xl border bg-card">
      <table aria-label={`Rekap bulanan ${year}`} className="w-full text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b bg-muted/50">
            <th scope="col" className="px-4 py-2.5 text-left font-medium">
              Bulan
            </th>
            {MEASURES.map((m) => (
              <th
                key={m.key}
                scope="col"
                title={m.title}
                className="px-3 py-2.5 text-right font-medium whitespace-nowrap"
              >
                {m.title ? <abbr title={m.title}>{m.label}</abbr> : m.label}
              </th>
            ))}
            <th scope="col" className="px-4 py-2.5 text-right font-medium whitespace-nowrap">
              Jam kerja
            </th>
          </tr>
        </thead>
        <tbody>
          {row.months.slice(0, lastMonth + 1).map((tally, index) => {
            const month = `${year}-${String(index + 1).padStart(2, '0')}`;
            const isSelected = month === selected;
            return (
              <tr
                key={month}
                className={cn('border-b last:border-0', isSelected && 'bg-accent/50')}
              >
                <th scope="row" className="px-2 py-1 text-left font-medium">
                  <button
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => onSelect(month)}
                    className={cn(
                      'rounded-md px-2 py-1.5 text-left hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      isSelected && 'text-primary',
                    )}
                  >
                    {MONTHS[index]}
                  </button>
                </th>
                {MEASURES.map((m) => (
                  <td
                    key={m.key}
                    className={cn('px-3 py-2 text-right tabular', cellTone(tally[m.key], m.tone))}
                  >
                    {tally[m.key]}
                  </td>
                ))}
                <td className="px-4 py-2 text-right whitespace-nowrap tabular">
                  {hours(tally.workedMinutes)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="border-t bg-muted/30 font-semibold">
          <tr>
            <th scope="row" className="px-4 py-2.5 text-left">
              Total
            </th>
            {MEASURES.map((m) => (
              <td key={m.key} className="px-3 py-2.5 text-right tabular">
                {row.totals[m.key]}
              </td>
            ))}
            <td className="px-4 py-2.5 text-right whitespace-nowrap tabular">
              {hours(row.totals.workedMinutes)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function MonthDays({
  employee,
  month,
  today,
  canGoBack,
  canGoForward,
  onMonth,
}: {
  employee: EmployeeDto;
  month: string;
  today: string;
  canGoBack: boolean;
  canGoForward: boolean;
  onMonth(month: string): void;
}) {
  const location = useLocation();
  const days = useEmployeeMonth(employee.id, month);
  const { from, to } = monthRange(month);
  const back = { to: `${location.pathname}${location.search}`, label: employee.fullName };

  return (
    <section aria-labelledby="days-heading">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 id="days-heading" className="font-display text-2xl font-semibold tracking-tight">
          {formatMonth(month)}
        </h2>
        <div className="flex gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Bulan sebelumnya"
            disabled={!canGoBack}
            onClick={() => onMonth(addDays(from, -1).slice(0, 7))}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Bulan berikutnya"
            disabled={!canGoForward}
            onClick={() => onMonth(addDays(to, 1).slice(0, 7))}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>

      {days.isError ? (
        <ErrorPanel error={days.error} onRetry={() => void days.refetch()} />
      ) : !days.data ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : (
        <div className="relative overflow-x-auto rounded-xl border bg-card">
          <table
            aria-label={`Absensi harian ${formatMonth(month)}`}
            aria-busy={days.isPlaceholderData}
            className={cn('w-full text-sm', days.isPlaceholderData && 'opacity-60')}
          >
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b bg-muted/50">
                <th scope="col" className="px-4 py-2.5 text-left font-medium">
                  Tanggal
                </th>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">
                  Keterangan
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Masuk
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Pulang
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                  Jam kerja
                </th>
                <th scope="col" className="w-20 px-4 py-2.5">
                  <span className="sr-only">Rincian</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {days.data.days.map((day) => {
                const record = day.attendance;
                const label = dayLabel(day, today);
                return (
                  <tr
                    key={day.date}
                    className={cn(
                      'border-b last:border-0',
                      MUTED_KINDS.has(day.kind) && 'text-muted-foreground',
                      day.kind === 'ABSENT' && 'bg-missing/4',
                    )}
                  >
                    <th scope="row" className="px-4 py-2 text-left font-normal whitespace-nowrap">
                      <span className="inline-block w-9 text-xs uppercase">
                        {weekdayOf(day.date)}
                      </span>
                      <span className="font-medium tabular">{Number(day.date.slice(8))}</span>
                    </th>
                    <td className="px-3 py-2">
                      {record ? (
                        <StatusBadge
                          status={record.status}
                          dayType={record.dayType}
                          locationMissing={!record.hasLocation.checkIn}
                        />
                      ) : (
                        label && (
                          <span
                            className={cn(
                              'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
                              label.tone,
                            )}
                          >
                            {label.label}
                          </span>
                        )
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular">
                      {record ? formatWibTime(record.checkIn.at) : ''}
                    </td>
                    <td className="px-3 py-2 text-right tabular">
                      {record ? (record.checkOut ? formatWibTime(record.checkOut.at) : '—') : ''}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap tabular">
                      {record?.workedMinutes != null && record.checkOut
                        ? formatDuration(record.workedMinutes)
                        : ''}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {record && (
                        <Link
                          to={`/admin/absensi/${record.id}`}
                          state={{ back }}
                          aria-label={`Rincian absensi ${formatCalendarDate(day.date)}`}
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          Rincian
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function PersonPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const employee = useEmployee(id);
  const today = wibDate(new Date());
  const thisMonth = today.slice(0, 7);
  const thisYear = today.slice(0, 4);
  const [filters, setFilters] = useUrlFilters({ bulan: thisMonth });
  const month = MONTH.test(filters.bulan) && filters.bulan <= thisMonth ? filters.bulan : thisMonth;
  const year = month.slice(0, 4);
  const yearRow = useEmployeeYear(id, year);

  if (employee.isError) {
    return (
      <div className="w-full max-w-6xl">
        <BackToList />
        <ErrorPanel error={employee.error} onRetry={() => void employee.refetch()} />
      </div>
    );
  }
  if (!employee.data) {
    return (
      <div className="w-full max-w-6xl space-y-6">
        <BackToList />
        <Skeleton className="h-16 w-80" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  const person = employee.data;
  const hireMonth = person.hireDate.slice(0, 7);
  const firstYear = Math.max(Number(hireMonth.slice(0, 4)), Number(thisYear) - YEARS_SHOWN + 1);
  const years = Array.from({ length: Number(thisYear) - firstYear + 1 }, (_, i) =>
    String(Number(thisYear) - i),
  );
  const lastMonth = year === thisYear ? Number(thisMonth.slice(5)) - 1 : 11;
  const firstMonth = [hireMonth, `${firstYear}-01`].reduce((a, b) => (a > b ? a : b));
  const chooseMonth = (next: string) => setFilters({ bulan: next });
  const chooseYear = (next: string) => chooseMonth(next === thisYear ? thisMonth : `${next}-12`);

  return (
    <div className="w-full max-w-6xl">
      <BackToList />
      <header className="mb-8 flex items-center gap-4">
        <span
          aria-hidden
          className="grid size-16 shrink-0 place-items-center rounded-full bg-ink font-display text-2xl font-semibold text-gold ring-1 ring-gold/40 ring-offset-2 ring-offset-background"
        >
          {initials(person.fullName)}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-semibold tracking-tight">{person.fullName}</h1>
          <p className="mt-0.5 text-muted-foreground">
            <span className="tabular">{person.employeeNumber}</span> · {person.position.name} ·{' '}
            {person.department.name}
          </p>
        </div>
      </header>

      <div className="grid gap-10 xl:grid-cols-[17rem_minmax(0,1fr)] xl:items-start">
        <Profile employee={person} canEditLeave={user?.role === 'HR_ADMIN'} />

        <div className="min-w-0 space-y-10">
          <section aria-labelledby="year-heading">
            <div className="mb-3 flex items-end justify-between gap-4">
              <h2 id="year-heading" className="font-display text-2xl font-semibold tracking-tight">
                Rekap {year}
              </h2>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                Tahun
                <NativeSelect
                  value={year}
                  onChange={(event) => chooseYear(event.target.value)}
                  className="w-28"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
            {yearRow.isError ? (
              <ErrorPanel error={yearRow.error} onRetry={() => void yearRow.refetch()} />
            ) : yearRow.data === undefined ? (
              <Skeleton className="h-72 rounded-xl" />
            ) : yearRow.data === null ? (
              <p className="rounded-xl border border-dashed px-5 py-10 text-center text-sm text-muted-foreground">
                Belum ada masa kerja di tahun {year}.
              </p>
            ) : (
              <YearTable
                row={yearRow.data}
                year={year}
                lastMonth={lastMonth}
                selected={month}
                onSelect={chooseMonth}
              />
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Pilih bulan untuk melihat absensinya per hari. Alpa dihitung dari hari kerja yang
              sudah lewat tanpa absen maupun cuti yang disetujui.
            </p>
          </section>

          <MonthDays
            employee={person}
            month={month}
            today={today}
            canGoBack={month > firstMonth}
            canGoForward={month < thisMonth}
            onMonth={chooseMonth}
          />
        </div>
      </div>
    </div>
  );
}

function BackToList() {
  return (
    <Link
      to="/admin/data-karyawan"
      className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ChevronLeft className="size-4" aria-hidden />
      Data karyawan
    </Link>
  );
}
