import { LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import type { AttendanceRow, OvertimeDecision, OvertimeStatus } from '@remcheck/contracts';
import { DataTable, type Column, type TableState } from '@/components/DataTable';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/auth';
import { formatDuration, formatWibDate, formatWibTime } from '@/lib/wib';
import { errorText, PageHeader, useUrlFilters } from '../shared';
import { useOvertime, useReviewOvertime } from '../attendance/queries';

const TABS: { value: OvertimeStatus; label: string; empty: string }[] = [
  { value: 'PENDING', label: 'Menunggu', empty: 'Tidak ada lembur yang menunggu tinjauan.' },
  { value: 'APPROVED', label: 'Disetujui', empty: 'Belum ada lembur yang disetujui.' },
  { value: 'REJECTED', label: 'Ditolak', empty: 'Belum ada lembur yang ditolak.' },
];

const DECISION_COPY: Record<OvertimeDecision, { title: string; action: string; done: string }> = {
  APPROVED: { title: 'Setujui lembur', action: 'Setujui', done: 'disetujui' },
  REJECTED: { title: 'Tolak lembur', action: 'Tolak', done: 'ditolak' },
};

function ReviewDialog({
  target,
  onClose,
}: {
  target: { row: AttendanceRow; decision: OvertimeDecision } | null;
  onClose(): void;
}) {
  const review = useReviewOvertime();
  const [note, setNote] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const copy = target ? DECISION_COPY[target.decision] : DECISION_COPY.APPROVED;

  const close = () => {
    setNote('');
    setFailure(null);
    onClose();
  };
  const submit = () => {
    if (!target) return;
    review.mutate(
      { attendanceId: target.row.id, decision: target.decision, note: note.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(`Lembur ${target.row.employee.fullName} ${copy.done}.`);
          close();
        },
        onError: (error) => setFailure(errorText(error)),
      },
    );
  };

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>
            {target &&
              `${target.row.employee.fullName}, ${formatWibDate(target.row.workDate)}${
                target.row.workedMinutes !== null && target.row.checkOut
                  ? `, ${formatDuration(target.row.workedMinutes)}`
                  : ''
              }.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="overtime-note">Catatan (opsional)</Label>
          <Textarea
            id="overtime-note"
            rows={3}
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        {failure && (
          <p role="alert" className="text-sm text-missing">
            {failure}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            Batal
          </Button>
          <Button
            variant={target?.decision === 'REJECTED' ? 'destructive' : 'default'}
            disabled={review.isPending}
            onClick={submit}
          >
            {review.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
            {copy.action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function OvertimePage() {
  const { user } = useAuth();
  const [filters, setFilters] = useUrlFilters({ status: 'PENDING', page: '1' });
  const status = (
    TABS.some((t) => t.value === filters.status) ? filters.status : 'PENDING'
  ) as OvertimeStatus;
  const page = Math.max(1, Number(filters.page) || 1);
  const overtime = useOvertime(status, page);
  const [reviewing, setReviewing] = useState<{
    row: AttendanceRow;
    decision: OvertimeDecision;
  } | null>(null);
  const tab = TABS.find((t) => t.value === status)!;

  const columns: Column<AttendanceRow>[] = [
    {
      key: 'date',
      header: 'Tanggal',
      cell: (row) => (
        <Link
          to={`/admin/absensi/${row.id}`}
          className="font-medium whitespace-nowrap underline-offset-4 hover:underline"
        >
          {formatWibDate(row.workDate)}
          <span className="block text-xs font-normal text-muted-foreground">
            {row.dayType === 'HOLIDAY' ? 'Hari libur' : 'Akhir pekan'}
          </span>
        </Link>
      ),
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
      key: 'time',
      header: 'Jam',
      className: 'tabular whitespace-nowrap',
      cell: (row) =>
        `${formatWibTime(row.checkIn.at)} – ${row.checkOut ? formatWibTime(row.checkOut.at) : '—'}`,
    },
    {
      key: 'worked',
      header: 'Durasi',
      className: 'tabular whitespace-nowrap',
      cell: (row) =>
        row.workedMinutes !== null && row.checkOut ? formatDuration(row.workedMinutes) : '—',
    },
    status === 'PENDING'
      ? {
          key: 'actions',
          header: <span className="sr-only">Aksi</span>,
          className: 'text-right whitespace-nowrap',
          cell: (row) =>
            row.employee.id === user?.employeeId ? (
              <span className="text-sm text-muted-foreground">Lemburmu: ditinjau admin lain</span>
            ) : (
              <div className="flex justify-end gap-2">
                <Button size="sm" onClick={() => setReviewing({ row, decision: 'APPROVED' })}>
                  Setujui
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setReviewing({ row, decision: 'REJECTED' })}
                >
                  Tolak
                </Button>
              </div>
            ),
        }
      : {
          key: 'note',
          header: 'Catatan',
          cell: (row) => (
            <span className="text-sm text-muted-foreground">{row.overtimeReview?.note ?? '—'}</span>
          ),
        },
  ];

  const state: TableState<AttendanceRow> = overtime.isError
    ? {
        status: 'error',
        message: errorText(overtime.error),
        onRetry: () => void overtime.refetch(),
      }
    : overtime.data
      ? { status: 'success', page: overtime.data, refreshing: overtime.isPlaceholderData }
      : { status: 'loading' };

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader eyebrow="Tinjauan" title="Lembur">
        Absensi di akhir pekan dan hari libur tercatat sebagai lembur dan perlu ditinjau.
      </PageHeader>
      <DataTable
        columns={columns}
        rowKey={(row) => row.id}
        state={state}
        onPageChange={(next) => setFilters({ page: String(next) })}
        emptyState={tab.empty}
        toolbar={
          <Tabs value={status} onValueChange={(value) => setFilters({ status: value })}>
            <TabsList>
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        }
      />
      <ReviewDialog target={reviewing} onClose={() => setReviewing(null)} />
    </div>
  );
}
