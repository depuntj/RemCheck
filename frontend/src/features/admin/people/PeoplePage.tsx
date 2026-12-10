import { ChevronRight, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { EmployeeDto } from '@remcheck/contracts';
import { DataTable, type Column, type TableState } from '@/components/DataTable';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { formatCalendarDate } from '@/lib/wib';
import { errorText, PageHeader, useUrlFilters } from '../shared';
import { useEmployees } from '../employees/queries';
import { useMasterList } from '../master-data/queries';

const SEARCH_DELAY_MS = 300;

export const personPath = (id: string) => `/admin/data-karyawan/${id}`;

const columns: Column<EmployeeDto>[] = [
  {
    key: 'name',
    header: 'Nama',
    cell: (row) => (
      <div className="min-w-44">
        <Link
          to={personPath(row.id)}
          className="font-medium hover:text-primary hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {row.fullName}
        </Link>
        <p className="text-xs text-muted-foreground">{row.email}</p>
      </div>
    ),
  },
  {
    key: 'number',
    header: 'NIK',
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
    key: 'hired',
    header: 'Mulai bekerja',
    className: 'whitespace-nowrap',
    cell: (row) => formatCalendarDate(row.hireDate),
  },
  {
    key: 'leave',
    header: 'Jatah cuti',
    className: 'tabular whitespace-nowrap',
    cell: (row) => `${row.annualLeaveDays} hari`,
  },
  {
    key: 'open',
    header: <span className="sr-only">Buka</span>,
    className: 'w-10 text-right',
    cell: (row) => (
      <Link
        to={personPath(row.id)}
        aria-label={`Lihat data ${row.fullName}`}
        className="inline-grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <ChevronRight className="size-4" aria-hidden />
      </Link>
    ),
  },
];

export function PeoplePage() {
  const [filters, setFilters] = useUrlFilters({ q: '', departmentId: '', page: '1' });
  const [search, setSearch] = useState(filters.q);
  const page = Math.max(1, Number(filters.page) || 1);
  const employees = useEmployees({ page, search: filters.q, departmentId: filters.departmentId });
  const departments = useMasterList('departments');

  useEffect(() => {
    if (search === filters.q) return;
    const timer = window.setTimeout(() => setFilters({ q: search.trim() }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search, filters.q, setFilters]);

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
    <div className="w-full max-w-6xl">
      <PageHeader title="Data karyawan">
        Profil setiap karyawan, dengan absensinya per hari dan per bulan.
      </PageHeader>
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
              <Label htmlFor="people-search">Cari</Label>
              <div className="relative">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="people-search"
                  type="search"
                  placeholder="Nama atau NIK"
                  className="pl-9"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="people-dept">Departemen</Label>
              <NativeSelect
                id="people-dept"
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
    </div>
  );
}
