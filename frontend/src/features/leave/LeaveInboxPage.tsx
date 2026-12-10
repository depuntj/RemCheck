import { LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import type { LeaveDto, LeaveStatus } from '@remcheck/contracts';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/auth';
import { formatWibDate } from '@/lib/wib';
import { ErrorPanel, PageHeader, errorText, useUrlFilters } from '../admin/shared';
import { LEAVE_TYPE_LABEL, formatLeaveRange, workdayCount } from './labels';
import { useDecideLeave, useLeaveInbox } from './queries';

const TABS: { value: LeaveStatus; label: string; empty: string }[] = [
  { value: 'PENDING', label: 'Menunggu', empty: 'Tidak ada cuti yang menunggu keputusan.' },
  { value: 'APPROVED', label: 'Disetujui', empty: 'Belum ada cuti yang disetujui.' },
  { value: 'REJECTED', label: 'Ditolak', empty: 'Belum ada cuti yang ditolak.' },
  { value: 'CANCELLED', label: 'Dibatalkan', empty: 'Belum ada cuti yang dibatalkan.' },
];

function RejectDialog({ leave, onClose }: { leave: LeaveDto | null; onClose(): void }) {
  const decide = useDecideLeave();
  const [note, setNote] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const close = () => {
    setNote('');
    setFailure(null);
    onClose();
  };
  const submit = () => {
    if (!leave) return;
    if (note.trim().length < 3) {
      setFailure('Tulis alasan penolakan, minimal 3 karakter.');
      return;
    }
    decide.mutate(
      { id: leave.id, decision: 'reject', note: note.trim() },
      {
        onSuccess: () => {
          toast.success(`Cuti ${leave.employee.fullName} ditolak.`);
          close();
        },
        onError: (error) => setFailure(errorText(error)),
      },
    );
  };

  return (
    <Dialog open={leave !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tolak cuti</DialogTitle>
          <DialogDescription>
            {leave &&
              `${leave.employee.fullName}, ${formatLeaveRange(leave.startDate, leave.endDate)}. Alasannya ditampilkan ke karyawan.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="leave-reject-note">Alasan penolakan</Label>
          <Textarea
            id="leave-reject-note"
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            aria-invalid={failure !== null}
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
          <Button variant="destructive" disabled={decide.isPending} onClick={submit}>
            {decide.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
            Tolak cuti
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LeaveCard({
  leave,
  isOwn,
  isHr,
  onReject,
}: {
  leave: LeaveDto;
  isOwn: boolean;
  isHr: boolean;
  onReject(): void;
}) {
  const decide = useDecideLeave();
  const headingId = `leave-${leave.id}`;
  const open = leave.status === 'PENDING';
  const approve = () =>
    decide.mutate(
      { id: leave.id, decision: 'approve' },
      {
        onSuccess: () => toast.success(`Cuti ${leave.employee.fullName} disetujui.`),
        onError: (error) => toast.error(errorText(error)),
      },
    );

  return (
    <article aria-labelledby={headingId} className="rounded-xl border bg-card p-5">
      <div className="min-w-0">
        <h2 id={headingId} className="font-semibold">
          {leave.employee.fullName}
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {leave.employee.departmentName}
          </span>
        </h2>
        <p className="text-sm text-muted-foreground">
          {formatLeaveRange(leave.startDate, leave.endDate)}
        </p>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:max-w-sm">
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Jenis</dt>
          <dd className="mt-0.5 font-semibold">{LEAVE_TYPE_LABEL[leave.type]}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Lama</dt>
          <dd className="mt-0.5 font-semibold tabular">{workdayCount(leave.days)}</dd>
        </div>
      </dl>
      <p className="mt-4 text-sm">{leave.reason}</p>

      {leave.decidedAt && leave.status !== 'CANCELLED' && (
        <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">
          Diputuskan {formatWibDate(leave.decidedAt)}
          {leave.decisionNote && (
            <>
              : <span className="text-foreground">“{leave.decisionNote}”</span>
            </>
          )}
        </p>
      )}
      {open && isOwn && (
        <p className="mt-5 border-t pt-4 text-sm text-muted-foreground">
          Cutimu sendiri: diputuskan HR lain.
        </p>
      )}
      {open && !isOwn && !isHr && (
        <p className="mt-5 border-t pt-4 text-sm text-muted-foreground">
          Hanya HR yang memutuskan cuti.
        </p>
      )}
      {leave.canDecide && (
        <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
          <Button disabled={decide.isPending} onClick={approve}>
            {decide.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
            Setujui
          </Button>
          <Button variant="outline" disabled={decide.isPending} onClick={onReject}>
            Tolak
          </Button>
        </div>
      )}
    </article>
  );
}

export function LeaveInboxPage() {
  const { user } = useAuth();
  const [filters, setFilters] = useUrlFilters({ status: 'PENDING' });
  const status = (
    TABS.some((t) => t.value === filters.status) ? filters.status : 'PENDING'
  ) as LeaveStatus;
  const inbox = useLeaveInbox(status);
  const [rejecting, setRejecting] = useState<LeaveDto | null>(null);
  const isHr = user?.role === 'HR_ADMIN';
  const tab = TABS.find((t) => t.value === status)!;

  return (
    <div className="w-full max-w-3xl">
      <PageHeader eyebrow="Cuti, sakit, dan izin" title="Cuti">
        {isHr
          ? 'Cuti yang disetujui menutup absen di hari itu dan tidak dihitung belum absen.'
          : 'Cuti diputuskan oleh HR. Kamu bisa melihat semua pengajuan.'}
      </PageHeader>

      <Tabs value={status} onValueChange={(value) => setFilters({ status: value })}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="mt-5" aria-busy={inbox.isPending}>
        {inbox.isPending && (
          <div className="space-y-3">
            <Skeleton className="h-48 rounded-xl" />
            <Skeleton className="h-48 rounded-xl" />
          </div>
        )}
        {inbox.isError && <ErrorPanel error={inbox.error} onRetry={() => void inbox.refetch()} />}
        {inbox.isSuccess && inbox.data.length === 0 && (
          <p className="rounded-xl border border-dashed px-5 py-12 text-center text-sm text-muted-foreground">
            {tab.empty}
          </p>
        )}
        {inbox.isSuccess && inbox.data.length > 0 && (
          <div className="space-y-3">
            {inbox.data.map((leave) => (
              <LeaveCard
                key={leave.id}
                leave={leave}
                isOwn={leave.employee.id === user?.employeeId}
                isHr={isHr}
                onReject={() => setRejecting(leave)}
              />
            ))}
          </div>
        )}
      </div>

      <RejectDialog leave={rejecting} onClose={() => setRejecting(null)} />
    </div>
  );
}
