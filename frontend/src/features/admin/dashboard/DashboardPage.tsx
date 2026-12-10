import { ArrowUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { EmployeeSummary } from '@remcheck/contracts';
import { Link } from 'react-router';
import { cn } from 'cn';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { formatWibDate, wibDate } from '@/lib/wib';
import { ErrorPanel, PageHeader, useUrlFilters } from '../shared';
import { useDashboard } from '../attendance/queries';

function Stat({
  label,
  value,
  of,
  tone,
  to,
}: {
  label: string;
  value: number;
  of?: number;
  tone?: string;
  to?: string;
}) {
  const body: ReactNode = (
    <>
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-2 flex items-baseline gap-1.5">
        <span className={cn('font-display text-5xl font-semibold tracking-tight tabular', tone)}>
          {value}
        </span>
        {of !== undefined && <span className="text-muted-foreground tabular">/ {of}</span>}
      </dd>
    </>
  );
  return (
    <div className="relative rounded-xl border bg-card p-5">
      {to ? (
        <Link to={to} className="group block focus-visible:outline-none">
          <span className="absolute inset-0 rounded-xl group-focus-visible:ring-2 group-focus-visible:ring-ring" />
          {body}
          <ArrowUpRight
            aria-hidden
            className="absolute top-4 right-4 size-4 text-muted-foreground transition-colors group-hover:text-foreground"
          />
        </Link>
      ) : (
        body
      )}
    </div>
  );
}

function PeopleSection({
  id,
  title,
  people,
  empty,
}: {
  id: string;
  title: string;
  people: EmployeeSummary[];
  empty: string;
}) {
  return (
    <section aria-labelledby={id} className="mt-8">
      <h2 id={id} className="mb-3 text-lg font-semibold">
        {title}
        <span className="ml-2 font-normal text-muted-foreground tabular">{people.length}</span>
      </h2>
      {people.length === 0 ? (
        <p className="rounded-xl border border-dashed px-5 py-10 text-center text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul className="grid gap-2 lg:grid-cols-2">
          {people.map((person) => (
            <li
              key={person.id}
              className="flex items-center justify-between gap-4 rounded-xl border bg-card px-5 py-3"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{person.fullName}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {person.positionName} · {person.departmentName}
                </p>
              </div>
              <span className="shrink-0 text-sm text-muted-foreground tabular">
                {person.employeeNumber}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function DashboardPage() {
  const today = wibDate(new Date());
  const [filters, setFilters] = useUrlFilters({ tanggal: today });
  const date = /^\d{4}-\d{2}-\d{2}$/.test(filters.tanggal) ? filters.tanggal : today;
  const dashboard = useDashboard(date);
  const data = dashboard.data;
  const isToday = date === today;

  return (
    <div className="w-full max-w-5xl">
      <PageHeader
        title={formatWibDate(date)}
        actions={
          <div className="flex items-center gap-2">
            <Label htmlFor="dashboard-date" className="text-sm text-muted-foreground">
              Tanggal
            </Label>
            <Input
              id="dashboard-date"
              type="date"
              max={today}
              value={date}
              onChange={(event) => setFilters({ tanggal: event.target.value || today })}
              className="w-auto tabular"
            />
          </div>
        }
      >
        {isToday ? 'Kehadiran hari ini, diperbarui setiap menit.' : 'Kehadiran pada tanggal ini.'}
      </PageHeader>

      {dashboard.isError && (
        <ErrorPanel error={dashboard.error} onRetry={() => void dashboard.refetch()} />
      )}

      {dashboard.isPending && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      )}

      {data && (
        <>
          {data.dayType !== 'WORKDAY' && (
            <p className="mb-4 rounded-lg bg-overtime/10 px-4 py-3 text-sm text-overtime">
              {data.dayType === 'HOLIDAY' ? 'Hari libur' : 'Akhir pekan'}: absensi hari ini dihitung
              sebagai lembur dan menunggu tinjauan.
            </p>
          )}
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            <Stat label="Hadir" value={data.present} of={data.activeEmployees} />
            <Stat
              label="Terlambat"
              value={data.late}
              tone={data.late > 0 ? 'text-late' : undefined}
              to={`/admin/absensi?from=${date}&to=${date}&status=late`}
            />
            <Stat
              label="Lembur menunggu"
              value={data.overtimePending}
              tone={data.overtimePending > 0 ? 'text-overtime' : undefined}
              to="/admin/lembur"
            />
            <Stat
              label="Koreksi menunggu"
              value={data.correctionsPending}
              to="/admin/persetujuan"
            />
            <Stat label="Cuti menunggu" value={data.leavePending} to="/admin/cuti" />
          </dl>

          <PeopleSection
            id="not-checked-in"
            title="Belum absen masuk"
            people={data.notCheckedIn}
            empty={
              data.dayType === 'WORKDAY'
                ? 'Semua karyawan aktif sudah absen masuk.'
                : 'Tidak ada yang wajib absen hari ini.'
            }
          />
          {data.onLeave.length > 0 && (
            <PeopleSection id="on-leave" title="Sedang cuti" people={data.onLeave} empty="" />
          )}
        </>
      )}
    </div>
  );
}
