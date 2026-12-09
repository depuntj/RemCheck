import { Download, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import type { AttendanceFilter, AttendanceRow } from '@remcheck/contracts';
import { DataTable, type Column, type TableState } from '@/components/DataTable';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { downloadFile } from '@/lib/download';
import { formatDuration, formatWibTime, wibDate } from '@/lib/wib';
import { errorText, PageHeader, useUrlFilters } from '../shared';
import { useMasterList } from '../master-data/queries';
import { filterParams, useAttendanceList, type AttendanceFilters } from './queries';

const FILTER_LABEL: Record<AttendanceFilter, string> = {
  late: 'Terlambat',
  short: 'Kurang jam',
  missing: 'Tidak checkout',
  overtime: 'Lembur',
  corrected: 'Dikoreksi',
};

// Typed as a full Record, so a filter added to the contract fails the build here.
const ATTENDANCE_FILTERS = Object.keys(FILTER_LABEL) as AttendanceFilter[];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const shortDate = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

const columns: Column<AttendanceRow>[] = [
  {
    key: 'date',
    header: 'Tanggal',
    className: 'whitespace-nowrap tabular',
    cell: (row) => shortDate.format(new Date(`${row.workDate}T00:00:00Z`)),
  },
  {
    key: 'employee',
    header: 'Karyawan',
    cell: (row) => (
      <div className="min-w-40">
        <p className="font-medium">{row.employee.fullName}</p>
        <p className="text-xs text-muted-foreground">{row.employee.departmentName}</p>
      </div>
    ),
  },
  {
    key: 'in',
    header: 'Masuk',
    className: 'tabular',
    cell: (row) => formatWibTime(row.checkIn.at),
  },
  {
    key: 'out',
    header: 'Pulang',
    className: 'tabular',
    cell: (row) => (row.checkOut ? formatWibTime(row.checkOut.at) : '—'),
  },
  {
    key: 'worked',
    header: 'Durasi',
    className: 'whitespace-nowrap tabular',
    cell: (row) =>
      row.workedMinutes !== null && row.checkOut ? formatDuration(row.workedMinutes) : '—',
  },
  {
    key: 'status',
    header: 'Status',
    cell: (row) => (
      <StatusBadge
        status={row.status}
        dayType={row.dayType}
        locationMissing={!row.hasLocation.checkIn}
      />
    ),
  },
];

export function AttendanceListPage() {
  const navigate = useNavigate();
  const today = wibDate(new Date());
  const [raw, setFilters] = useUrlFilters({
    from: `${today.slice(0, 7)}-01`,
    to: today,
    departmentId: '',
    status: '',
    page: '1',
  });
  const filters: AttendanceFilters = {
    from: DATE.test(raw.from) ? raw.from : `${today.slice(0, 7)}-01`,
    to: DATE.test(raw.to) ? raw.to : today,
    departmentId: raw.departmentId,
    status: (ATTENDANCE_FILTERS as readonly string[]).includes(raw.status)
      ? (raw.status as AttendanceFilter)
      : '',
  };
  const page = Math.max(1, Number(raw.page) || 1);
  const list = useAttendanceList(filters, page);
  const departments = useMasterList('departments');
  const [exporting, setExporting] = useState(false);

  const state: TableState<AttendanceRow> = list.isError
    ? { status: 'error', message: errorText(list.error), onRetry: () => void list.refetch() }
    : list.data
      ? { status: 'success', page: list.data, refreshing: list.isPlaceholderData }
      : { status: 'loading' };

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadFile(
        `/attendance/export.csv?${filterParams(filters)}`,
        `absensi_${filters.from}_${filters.to}.csv`,
      );
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl">
      <PageHeader
        eyebrow="Monitoring"
        title="Absensi"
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
      />

      <DataTable
        columns={columns}
        rowKey={(row) => row.id}
        state={state}
        onPageChange={(next) => setFilters({ page: String(next) })}
        onRowClick={(row) => navigate(`/admin/absensi/${row.id}`)}
        rowLabel={(row) => `${row.employee.fullName}, ${row.workDate}`}
        emptyState="Tidak ada absensi yang cocok dengan filter ini."
        toolbar={
          <form
            role="search"
            aria-label="Filter absensi"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
            onSubmit={(event) => event.preventDefault()}
          >
            <div className="space-y-1.5">
              <Label htmlFor="filter-from">Dari</Label>
              <Input
                id="filter-from"
                type="date"
                className="tabular"
                max={filters.to}
                value={filters.from}
                onChange={(e) => e.target.value && setFilters({ from: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filter-to">Sampai</Label>
              <Input
                id="filter-to"
                type="date"
                className="tabular"
                min={filters.from}
                max={today}
                value={filters.to}
                onChange={(e) => e.target.value && setFilters({ to: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filter-dept">Departemen</Label>
              <NativeSelect
                id="filter-dept"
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
            <div className="space-y-1.5">
              <Label htmlFor="filter-status">Status</Label>
              <NativeSelect
                id="filter-status"
                value={filters.status}
                onChange={(e) => setFilters({ status: e.target.value })}
              >
                <option value="">Semua status</option>
                {ATTENDANCE_FILTERS.map((f) => (
                  <option key={f} value={f}>
                    {FILTER_LABEL[f]}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </form>
        }
      />
    </div>
  );
}
