import { MapPin, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { EmployeeDto } from '@remcheck/contracts';
import { DataTable, type Column, type TableState } from '@/components/DataTable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { minutesToHHmm } from '@/lib/wib';
import { ConfirmDeleteDialog, errorText, PageHeader, useUrlFilters } from '../shared';
import { useMasterList } from '../master-data/queries';
import { EmployeeFormDialog } from './EmployeeFormDialog';
import { deleteEmployee, employeesKey, useEmployees } from './queries';

const clock = (minutes: number) => minutesToHHmm(minutes).replace(':', '.');
const SEARCH_DELAY_MS = 300;

export function EmployeesPage() {
  const [filters, setFilters] = useUrlFilters({ q: '', departmentId: '', page: '1' });
  const [search, setSearch] = useState(filters.q);
  const page = Math.max(1, Number(filters.page) || 1);
  const employees = useEmployees({ page, search: filters.q, departmentId: filters.departmentId });
  const departments = useMasterList('departments');
  const [editing, setEditing] = useState<{ employee: EmployeeDto | null } | null>(null);
  const [deleting, setDeleting] = useState<EmployeeDto | null>(null);

  useEffect(() => {
    if (search === filters.q) return;
    const timer = window.setTimeout(() => setFilters({ q: search.trim() }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search, filters.q, setFilters]);

  const columns: Column<EmployeeDto>[] = [
    {
      key: 'name',
      header: 'Nama',
      cell: (row) => (
        <div className="min-w-44">
          <p className="font-medium">{row.fullName}</p>
          <p className="text-xs text-muted-foreground">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'number',
      header: 'Nomor',
      className: 'tabular whitespace-nowrap',
      cell: (row) => row.employeeNumber,
    },
    {
      key: 'role',
      header: 'Jabatan',
      cell: (row) => (
        <div className="min-w-36">
          <p>{row.position.name}</p>
          <p className="text-xs text-muted-foreground">{row.department.name}</p>
        </div>
      ),
    },
    {
      key: 'schedule',
      header: 'Jadwal',
      className: 'whitespace-nowrap',
      cell: (row) => (
        <div>
          <p>{row.scheduleMode === 'CUSTOM' ? 'Kustom' : row.scheduleName}</p>
          <p className="text-xs text-muted-foreground tabular">
            {clock(row.schedule.windowStart)}–{clock(row.schedule.windowEnd)}
          </p>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Lokasi',
      cell: (row) =>
        row.locationRequired ? (
          <span className="inline-flex items-center gap-1 text-sm font-medium">
            <MapPin className="size-3.5" aria-hidden />
            Wajib
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">Opsional</span>
        ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Aksi</span>,
      className: 'w-24 text-right whitespace-nowrap',
      cell: (row) => (
        <>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Ubah ${row.fullName}`}
            onClick={() => setEditing({ employee: row })}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Hapus ${row.fullName}`}
            className="text-muted-foreground hover:text-missing"
            onClick={() => setDeleting(row)}
          >
            <Trash2 />
          </Button>
        </>
      ),
    },
  ];

  const state: TableState<EmployeeDto> = employees.isError
    ? {
        status: 'error',
        message: errorText(employees.error),
        onRetry: () => void employees.refetch(),
      }
    : employees.data
      ? { status: 'success', page: employees.data, refreshing: employees.isPlaceholderData }
      : { status: 'loading' };

  return (
    <div className="mx-auto w-full max-w-6xl">
      <PageHeader
        eyebrow="Data master"
        title="Karyawan"
        actions={
          <Button onClick={() => setEditing({ employee: null })}>
            <Plus aria-hidden />
            Tambah karyawan
          </Button>
        }
      />
      <DataTable
        columns={columns}
        rowKey={(row) => row.id}
        state={state}
        onPageChange={(next) => setFilters({ page: String(next) })}
        emptyState={
          filters.q || filters.departmentId
            ? 'Tidak ada karyawan yang cocok dengan pencarian ini.'
            : 'Belum ada karyawan.'
        }
        toolbar={
          <form
            role="search"
            aria-label="Cari karyawan"
            className="grid gap-3 sm:grid-cols-[1fr_16rem]"
            onSubmit={(event) => {
              event.preventDefault();
              setFilters({ q: search.trim() });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="employee-search">Cari</Label>
              <div className="relative">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="employee-search"
                  type="search"
                  placeholder="Nama atau nomor karyawan"
                  className="pl-9"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="employee-dept">Departemen</Label>
              <NativeSelect
                id="employee-dept"
                value={filters.departmentId}
                onChange={(event) => setFilters({ departmentId: event.target.value })}
              >
                <option value="">Semua departemen</option>
                {departments.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </form>
        }
      />
      <EmployeeFormDialog
        open={editing !== null}
        employee={editing?.employee ?? null}
        onClose={() => setEditing(null)}
      />
      <ConfirmDeleteDialog
        subject={deleting ? deleting.fullName : 'karyawan'}
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        remove={() => deleteEmployee(deleting!.id)}
        invalidate={employeesKey}
      />
    </div>
  );
}
