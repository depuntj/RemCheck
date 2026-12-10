import { ChevronRight, Download, LoaderCircle } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { YearlyReportRow, YearTally } from '@remcheck/contracts';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { downloadFile } from '@/lib/download';
import { formatWibDate, wibDate } from '@/lib/wib';
import { ErrorPanel, errorText, PageHeader, useUrlFilters } from '../shared';
import { useMasterList } from '../master-data/queries';
import { useYearlyReport, yearlyParams } from './queries';

const MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

type Tone = 'late' | 'missing' | 'overtime';

interface Measure {
  key: keyof YearTally;
  label: string;
  /** Spelled out for screen readers and on hover where the header is abbreviated. */
  title?: string;
  /** Coloured when not zero, so the days that need a look stand out. */
  tone?: Tone;
}

const ATTENDANCE: Measure[] = [
  { key: 'workdays', label: 'Hari kerja' },
  { key: 'present', label: 'Hadir' },
  { key: 'late', label: 'Telat', title: 'Terlambat', tone: 'late' },
  { key: 'shortHours', label: 'Kurang jam', tone: 'late' },
  { key: 'absent', label: 'Alpa', title: 'Tanpa keterangan', tone: 'missing' },
];

const LEAVE: Measure[] = [
  { key: 'annualLeave', label: 'Cuti', title: 'Cuti tahunan' },
  { key: 'sickLeave', label: 'Sakit' },
  { key: 'personalLeave', label: 'Izin' },
];

const MEASURES: Measure[] = [
  ...ATTENDANCE,
  ...LEAVE,
  { key: 'overtimeDays', label: 'Lembur', tone: 'overtime' },
];

const TONE: Record<Tone, string> = {
  late: 'font-semibold text-late',
  missing: 'font-semibold text-missing',
  overtime: 'font-semibold text-overtime',
};

const hours = (minutes: number) => `${Math.floor(minutes / 60).toLocaleString('id-ID')} j`;

function sum(rows: YearlyReportRow[]): YearTally {
  const total = { ...rows[0].totals };
  for (const key of Object.keys(total) as (keyof YearTally)[]) {
    total[key] = rows.reduce((acc, row) => acc + row.totals[key], 0);
  }
  return total;
}

function Counts({ tally }: { tally: YearTally }) {
  return (
    <>
      {MEASURES.map(({ key, tone }, i) => (
        <td
          key={key}
          className={cn(
            'px-3 py-3 text-right tabular',
            i === ATTENDANCE.length && 'border-l',
            tally[key] === 0 ? 'text-muted-foreground/60' : tone && TONE[tone],
          )}
        >
          {tally[key]}
        </td>
      ))}
      <td className="border-l px-3 py-3 text-right whitespace-nowrap tabular">
        {hours(tally.workedMinutes)}
      </td>
    </>
  );
}

function HeaderCells() {
  return (
    <>
      {MEASURES.map(({ key, label, title }, i) => (
        <th
          key={key}
          scope="col"
          title={title}
          className={cn(
            'px-3 py-2.5 text-right font-medium whitespace-nowrap',
            i === ATTENDANCE.length && 'border-l',
          )}
        >
          {title ? <abbr title={title}>{label}</abbr> : label}
        </th>
      ))}
      <th scope="col" className="border-l px-3 py-2.5 text-right font-medium whitespace-nowrap">
        Jam kerja
      </th>
    </>
  );
}

function MonthlySplit({ row }: { row: YearlyReportRow }) {
  return (
    <table aria-label={`Rincian bulanan ${row.employee.fullName}`} className="w-full text-sm">
      <thead className="text-xs text-muted-foreground">
        <tr>
          <th scope="col" className="px-3 py-2 text-left font-medium">
            Bulan
          </th>
          <HeaderCells />
        </tr>
      </thead>
      <tbody>
        {row.months.map((month, i) => (
          <tr key={MONTHS[i]} className="border-t border-border/70">
            <th scope="row" className="px-3 py-2 text-left font-medium">
              {MONTHS[i]}
            </th>
            <Counts tally={month} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const COLUMNS = MEASURES.length + 2;

export function YearlyReportPage() {
  const thisYear = Number(wibDate(new Date()).slice(0, 4));
  const [filters, setFilters] = useUrlFilters({ year: String(thisYear), departmentId: '' });
  const report = useYearlyReport(filters.year, filters.departmentId);
  const departments = useMasterList('departments');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    const all = report.data?.rows ?? [];
    if (!term) return all;
    return all.filter(
      ({ employee }) =>
        employee.fullName.toLowerCase().includes(term) ||
        employee.employeeNumber.toLowerCase().includes(term),
    );
  }, [report.data, search]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadFile(
        `/reports/yearly.csv?${yearlyParams(filters.year, filters.departmentId)}`,
        `laporan_tahunan_${filters.year}.csv`,
      );
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setExporting(false);
    }
  };

  const through = report.data?.through;

  return (
    <div className="w-full max-w-7xl">
      <PageHeader
        title={`Laporan tahunan ${filters.year}`}
        actions={
          <Button variant="outline" disabled={exporting} onClick={() => void exportCsv()}>
            {exporting ? (
              <LoaderCircle className="animate-spin" aria-hidden />
            ) : (
              <Download aria-hidden />
            )}
            Unduh CSV
          </Button>
        }
      >
        Kehadiran, cuti, sakit, izin, dan lembur setiap karyawan dalam setahun. Pilih nama untuk
        melihat rinciannya per bulan.
      </PageHeader>

      <form
        role="search"
        aria-label="Filter laporan"
        className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-[8rem_14rem_minmax(0,18rem)]"
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="space-y-1.5">
          <Label htmlFor="report-year">Tahun</Label>
          <NativeSelect
            id="report-year"
            value={filters.year}
            onChange={(e) => {
              setOpen(null);
              setFilters({ year: e.target.value });
            }}
          >
            {Array.from({ length: 5 }, (_, i) => String(thisYear - i)).map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="report-dept">Departemen</Label>
          <NativeSelect
            id="report-dept"
            value={filters.departmentId}
            onChange={(e) => setFilters({ departmentId: e.target.value })}
          >
            <option value="">Semua departemen</option>
            {departments.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="col-span-2 space-y-1.5 sm:col-span-1">
          <Label htmlFor="report-search">Cari karyawan</Label>
          <Input
            id="report-search"
            type="search"
            placeholder="Nama atau NIK"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </form>

      {report.isError ? (
        <ErrorPanel error={report.error} onRetry={() => void report.refetch()} />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table
            aria-label={`Laporan tahunan ${filters.year}`}
            className={cn('w-full min-w-[60rem] text-sm', report.isPlaceholderData && 'opacity-60')}
          >
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b bg-muted/50">
                <th scope="col" className="px-4 pt-2.5 text-left font-medium" rowSpan={2}>
                  Karyawan
                </th>
                <th
                  scope="colgroup"
                  colSpan={ATTENDANCE.length}
                  className="px-3 pt-2.5 text-center font-display text-sm font-semibold text-gold-ink"
                >
                  Kehadiran
                </th>
                <th
                  scope="colgroup"
                  colSpan={LEAVE.length}
                  className="border-l px-3 pt-2.5 text-center font-display text-sm font-semibold text-gold-ink"
                >
                  Cuti &amp; izin
                </th>
                <th className="border-l" colSpan={2} aria-hidden />
              </tr>
              <tr className="border-b bg-muted/50">
                <HeaderCells />
              </tr>
            </thead>
            <tbody>
              {!report.data &&
                Array.from({ length: 6 }, (_, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="px-4 py-3" colSpan={COLUMNS}>
                      <Skeleton className="h-4 w-1/3" />
                    </td>
                  </tr>
                ))}
              {report.data && rows.length === 0 && (
                <tr>
                  <td colSpan={COLUMNS} className="py-12 text-center text-muted-foreground">
                    {search
                      ? 'Tidak ada karyawan dengan nama itu.'
                      : 'Belum ada karyawan pada tahun ini.'}
                  </td>
                </tr>
              )}
              {rows.map((row) => {
                const isOpen = open === row.employee.id;
                return (
                  <Fragment key={row.employee.id}>
                    <tr className={cn('border-b', isOpen && 'bg-accent/40')}>
                      <td className="px-4 py-2">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpen(isOpen ? null : row.employee.id)}
                          className="group flex w-full items-center gap-2 rounded-md py-1 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          <ChevronRight
                            aria-hidden
                            className={cn(
                              'size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-snap',
                              isOpen && 'rotate-90 text-foreground',
                            )}
                          />
                          <span className="min-w-0">
                            <span className="block font-medium group-hover:underline group-hover:underline-offset-4">
                              {row.employee.fullName}
                            </span>
                            <span className="block text-xs text-muted-foreground tabular">
                              {row.employee.employeeNumber} · {row.employee.departmentName}
                              {row.employee.isDeleted && ' · sudah keluar'}
                            </span>
                          </span>
                        </button>
                      </td>
                      <Counts tally={row.totals} />
                    </tr>
                    {isOpen && (
                      <tr className="border-b bg-accent/20">
                        <td colSpan={COLUMNS} className="px-4 pt-1 pb-4 pl-10">
                          <MonthlySplit row={row} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            {rows.length > 1 && (
              <tfoot>
                <tr className="border-t-2 border-gold-ink/40 bg-muted/50 font-semibold">
                  <td className="px-4 py-3 font-display text-base">Total</td>
                  <Counts tally={sum(rows)} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      {through && (
        <p className="mt-3 text-sm text-muted-foreground">
          Dihitung sampai {formatWibDate(through)}.
          {through === wibDate(new Date()) && ' Hari ini belum dihitung sebagai alpa.'} Alpa adalah
          hari kerja tanpa absen dan tanpa cuti atau izin yang disetujui.
        </p>
      )}
    </div>
  );
}
