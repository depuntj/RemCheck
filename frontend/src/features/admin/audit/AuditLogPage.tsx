import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from 'cn';
import type { AuditAction, AuditEntryDto, AuditOutcome } from '@remcheck/contracts';
import { AUDIT_ACTIONS, AUDIT_OUTCOMES } from '@remcheck/contracts/audit';
import { DataTable, type Column, type TableState } from '@/components/DataTable';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { messageFor } from '@/lib/errors';
import { ROLE_LABEL } from '@/lib/roles';
import { wibDate } from '@/lib/wib';
import { errorText, PageHeader, useUrlFilters } from '../shared';
import { useAuditLog, type AuditFilters } from './queries';

export const ACTION_LABEL: Record<AuditAction, string> = {
  'auth.login': 'Masuk',
  'auth.changePassword': 'Mengganti kata sandi sendiri',
  'account.setRole': 'Mengganti peran akun',
  'account.resetPassword': 'Mereset kata sandi akun',
  'account.lock': 'Mengunci akun',
  'account.unlock': 'Membuka kunci akun',
  'employee.create': 'Menambah karyawan',
  'employee.update': 'Mengubah data karyawan',
  'employee.setLeaveAllowance': 'Mengubah jatah cuti',
  'employee.delete': 'Menghapus karyawan',
  'department.create': 'Menambah departemen',
  'department.update': 'Mengubah departemen',
  'department.delete': 'Menghapus departemen',
  'position.create': 'Menambah jabatan',
  'position.update': 'Mengubah jabatan',
  'position.delete': 'Menghapus jabatan',
  'schedule.create': 'Menambah jadwal kerja',
  'schedule.update': 'Mengubah jadwal kerja',
  'schedule.delete': 'Menghapus jadwal kerja',
  'holiday.create': 'Menambah hari libur',
  'holiday.update': 'Mengubah hari libur',
  'holiday.delete': 'Menghapus hari libur',
  'attendance.checkIn': 'Absen masuk',
  'attendance.checkOut': 'Absen pulang',
  'overtime.review': 'Meninjau lembur',
  'correction.create': 'Mengajukan koreksi absensi',
  'correction.approve': 'Menyetujui koreksi absensi',
  'correction.reject': 'Menolak koreksi absensi',
  'leave.create': 'Mengajukan cuti',
  'leave.cancel': 'Membatalkan cuti',
  'leave.approve': 'Menyetujui cuti',
  'leave.reject': 'Menolak cuti',
};

type Area = AuditAction extends `${infer A}.${string}` ? A : never;

// The select lists areas in this order; a full Record, so a new area fails the build here.
const AREA_LABEL: Record<Area, string> = {
  auth: 'Masuk dan kata sandi',
  account: 'Akun',
  employee: 'Karyawan',
  department: 'Departemen',
  position: 'Jabatan',
  schedule: 'Jadwal kerja',
  holiday: 'Hari libur',
  attendance: 'Absensi',
  overtime: 'Lembur',
  correction: 'Koreksi absensi',
  leave: 'Cuti',
};

const ACTION_GROUPS = Object.entries(AREA_LABEL).map(([area, label]) => ({
  label,
  actions: AUDIT_ACTIONS.filter((action) => action.startsWith(`${area}.`)),
}));

const OUTCOME: Record<AuditOutcome, { label: string; tone: string }> = {
  SUCCESS: { label: 'Berhasil', tone: 'bg-ontime/12 text-ontime' },
  REJECTED: { label: 'Ditolak', tone: 'bg-late/14 text-late' },
  ERROR: { label: 'Gagal', tone: 'bg-missing/12 text-missing' },
};

/** Neutral wording for the log; the app's own messages speak to the person acting. */
const REASON: Record<string, string> = {
  FORBIDDEN: 'Tidak punya akses',
  UNAUTHORIZED: 'Belum masuk',
  VALIDATION: 'Isian tidak valid',
  RATE_LIMITED: 'Terlalu banyak percobaan',
  ACCOUNT_LOCKED: 'Akun terkunci',
  INVALID_CREDENTIALS: 'Email atau kata sandi salah',
  NOT_FOUND: 'Data tidak ditemukan',
  SERVICE_UNAVAILABLE: 'Layanan tidak bisa dihubungi',
  INTERNAL: 'Kesalahan di server',
};

const reasonText = (code: string | null) =>
  code === null ? null : (REASON[code] ?? messageFor(code).replace(/\.$/, ''));

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SEARCH_DELAY_MS = 300;

const day = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const clock = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const columns: Column<AuditEntryDto>[] = [
  {
    key: 'at',
    header: 'Waktu',
    className: 'whitespace-nowrap tabular',
    cell: (row) => (
      <time dateTime={row.at}>
        <span className="block">{day.format(new Date(row.at))}</span>
        <span className="block text-xs text-muted-foreground">
          {clock.format(new Date(row.at))} WIB
        </span>
      </time>
    ),
  },
  {
    key: 'actor',
    header: 'Pelaku',
    cell: (row) => (
      <div className="min-w-44">
        <p className="font-medium">{row.actorName ?? row.actorEmail ?? 'Tidak dikenal'}</p>
        <p className="text-xs text-muted-foreground">
          {row.actorRole ? ROLE_LABEL[row.actorRole] : 'Akun tidak terdaftar'}
          {row.actorName && row.actorEmail ? ` · ${row.actorEmail}` : ''}
        </p>
      </div>
    ),
  },
  {
    key: 'action',
    header: 'Aksi',
    className: 'min-w-44',
    cell: (row) => ACTION_LABEL[row.action],
  },
  {
    key: 'target',
    header: 'Data',
    className: 'min-w-36',
    cell: (row) =>
      row.targetLabel ??
      (row.targetId ? (
        <span className="font-mono text-xs text-muted-foreground" title={row.targetId}>
          {row.targetId.slice(0, 8)}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      )),
  },
  {
    key: 'outcome',
    header: 'Hasil',
    className: 'min-w-36',
    cell: (row) => (
      <div className="space-y-1">
        <span
          className={cn(
            'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
            OUTCOME[row.outcome].tone,
          )}
        >
          {OUTCOME[row.outcome].label}
        </span>
        {row.outcome !== 'SUCCESS' && (
          <p className="text-xs text-muted-foreground">{reasonText(row.errorCode)}</p>
        )}
      </div>
    ),
  },
  {
    key: 'ip',
    header: 'Alamat IP',
    className: 'whitespace-nowrap',
    cell: (row) => <span className="font-mono text-xs text-muted-foreground">{row.ip ?? '—'}</span>,
  },
];

export function AuditLogPage() {
  const today = wibDate(new Date());
  const [raw, setFilters] = useUrlFilters({
    from: '',
    to: '',
    q: '',
    action: '',
    outcome: '',
    page: '1',
  });
  const filters: AuditFilters = {
    from: DATE.test(raw.from) ? raw.from : '',
    to: DATE.test(raw.to) ? raw.to : '',
    search: raw.q,
    action: (AUDIT_ACTIONS as readonly string[]).includes(raw.action)
      ? (raw.action as AuditAction)
      : '',
    outcome: (AUDIT_OUTCOMES as readonly string[]).includes(raw.outcome)
      ? (raw.outcome as AuditOutcome)
      : '',
  };
  const page = Math.max(1, Number(raw.page) || 1);
  const log = useAuditLog(filters, page);
  const [search, setSearch] = useState(raw.q);

  useEffect(() => {
    if (search === raw.q) return;
    const timer = window.setTimeout(() => setFilters({ q: search.trim() }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search, raw.q, setFilters]);

  const state: TableState<AuditEntryDto> = log.isError
    ? { status: 'error', message: errorText(log.error), onRetry: () => void log.refetch() }
    : log.data
      ? { status: 'success', page: log.data, refreshing: log.isPlaceholderData }
      : { status: 'loading' };
  const filtered = Object.values(filters).some(Boolean);

  return (
    <div className="w-full max-w-6xl">
      <PageHeader title="Log audit">
        Catatan setiap perubahan data, percobaan masuk, dan tindakan yang ditolak. Catatan tidak
        bisa diubah atau dihapus.
      </PageHeader>
      <DataTable
        columns={columns}
        rowKey={(row) => row.id}
        state={state}
        onPageChange={(next) => setFilters({ page: String(next) })}
        emptyState={
          filtered ? 'Tidak ada catatan yang cocok dengan filter ini.' : 'Belum ada catatan.'
        }
        toolbar={
          <form
            role="search"
            aria-label="Filter log audit"
            className="grid grid-cols-2 gap-3 lg:grid-cols-[minmax(12rem,1.4fr)_9.5rem_9.5rem_1.3fr_1fr]"
            onSubmit={(event) => {
              event.preventDefault();
              setFilters({ q: search.trim() });
            }}
          >
            <div className="col-span-2 space-y-1.5 lg:col-span-1">
              <Label htmlFor="audit-search">Pelaku</Label>
              <div className="relative">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="audit-search"
                  type="search"
                  placeholder="Nama atau email"
                  className="pl-9"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-from">Dari</Label>
              <Input
                id="audit-from"
                type="date"
                className="tabular"
                max={filters.to || today}
                value={filters.from}
                onChange={(e) => setFilters({ from: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-to">Sampai</Label>
              <Input
                id="audit-to"
                type="date"
                className="tabular"
                min={filters.from || undefined}
                max={today}
                value={filters.to}
                onChange={(e) => setFilters({ to: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-action">Aksi</Label>
              <NativeSelect
                id="audit-action"
                value={filters.action}
                onChange={(e) => setFilters({ action: e.target.value })}
              >
                <option value="">Semua aksi</option>
                {ACTION_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.actions.map((action) => (
                      <option key={action} value={action}>
                        {ACTION_LABEL[action]}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audit-outcome">Hasil</Label>
              <NativeSelect
                id="audit-outcome"
                value={filters.outcome}
                onChange={(e) => setFilters({ outcome: e.target.value })}
              >
                <option value="">Semua hasil</option>
                {AUDIT_OUTCOMES.map((outcome) => (
                  <option key={outcome} value={outcome}>
                    {OUTCOME[outcome].label}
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
