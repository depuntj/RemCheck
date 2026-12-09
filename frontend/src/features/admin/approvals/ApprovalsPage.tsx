import { ArrowRight, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import type { ApprovalSide, CorrectionDto, CorrectionStatus } from '@remcheck/contracts';
import { ApprovalTimeline } from '@/components/ApprovalTimeline';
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
import { formatWibDate, formatWibTime } from '@/lib/wib';
import { ErrorPanel, PageHeader, errorText, useUrlFilters } from '../shared';
import { useDecide, useInbox } from './queries';

const TABS: { value: CorrectionStatus; label: string; empty: string }[] = [
  {
    value: 'PENDING',
    label: 'Menunggu',
    empty: 'Tidak ada koreksi yang menunggu. Semua sudah diputuskan.',
  },
  { value: 'APPROVED', label: 'Diterapkan', empty: 'Belum ada koreksi yang diterapkan.' },
  { value: 'REJECTED', label: 'Ditolak', empty: 'Belum ada koreksi yang ditolak.' },
];

const clock = (iso: string | null) => (iso ? formatWibTime(iso) : '—');

function Change({ label, from, to }: { label: string; from: string | null; to: string | null }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 flex items-center gap-1.5 font-semibold tabular">
        {to ? (
          <>
            <span className="font-normal text-muted-foreground line-through">{clock(from)}</span>
            <ArrowRight className="size-3.5 text-muted-foreground" aria-label="menjadi" />
            {clock(to)}
          </>
        ) : (
          <span>
            {clock(from)} <span className="font-normal text-muted-foreground">(tetap)</span>
          </span>
        )}
      </dd>
    </div>
  );
}

function RejectDialog({
  correction,
  onClose,
}: {
  correction: CorrectionDto | null;
  onClose(): void;
}) {
  const decide = useDecide();
  const [note, setNote] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const close = () => {
    setNote('');
    setFailure(null);
    onClose();
  };
  const submit = () => {
    if (!correction) return;
    if (note.trim().length < 3) {
      setFailure('Tulis alasan penolakan, minimal 3 karakter.');
      return;
    }
    decide.mutate(
      { id: correction.id, note: note.trim() },
      {
        onSuccess: () => {
          toast.success(`Koreksi ${correction.employee.fullName} ditolak.`);
          close();
        },
        onError: (error) => setFailure(errorText(error)),
      },
    );
  };

  return (
    <Dialog open={correction !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tolak koreksi</DialogTitle>
          <DialogDescription>
            {correction &&
              `${correction.employee.fullName}, ${formatWibDate(correction.workDate)}. Alasannya ditampilkan ke karyawan.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="reject-note">Alasan penolakan</Label>
          <Textarea
            id="reject-note"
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
            Tolak koreksi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CorrectionCard({
  correction,
  side,
  isOwn,
  onReject,
}: {
  correction: CorrectionDto;
  side: ApprovalSide | null;
  isOwn: boolean;
  onReject(): void;
}) {
  const decide = useDecide();
  const headingId = `correction-${correction.id}`;
  const open = correction.status === 'PENDING';
  const canApprove =
    open && !isOwn && correction.canDecide && side !== null && correction.awaiting.includes(side);
  const canReject = open && !isOwn && correction.canDecide;

  const approve = () =>
    decide.mutate(
      { id: correction.id },
      {
        onSuccess: (updated) =>
          toast.success(
            updated.status === 'APPROVED'
              ? `Koreksi ${updated.employee.fullName} diterapkan.`
              : `Disetujui ${side}. Menunggu persetujuan ${updated.awaiting.join(' dan ')}.`,
          ),
        onError: (error) => toast.error(errorText(error)),
      },
    );

  return (
    <article aria-labelledby={headingId} className="rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 id={headingId} className="font-semibold">
            {correction.employee.fullName}
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {correction.employee.departmentName}
            </span>
          </h2>
          <p className="text-sm text-muted-foreground">{formatWibDate(correction.workDate)}</p>
        </div>
        <Link
          to={`/admin/absensi/${correction.attendanceId}`}
          className="text-sm font-medium underline decoration-muted-foreground/50 underline-offset-4 hover:decoration-foreground"
        >
          Lihat absensi
        </Link>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:max-w-sm">
        <Change
          label="Masuk"
          from={correction.current.checkInAt}
          to={correction.proposedCheckInAt}
        />
        <Change
          label="Pulang"
          from={correction.current.checkOutAt}
          to={correction.proposedCheckOutAt}
        />
      </dl>

      <ApprovalTimeline correction={correction} className="mt-5 border-t pt-5" />

      {open && isOwn && (
        <p className="mt-5 border-t pt-4 text-sm text-muted-foreground">
          Absensimu sendiri: diputuskan admin lain.
        </p>
      )}
      {(canApprove || canReject) && (
        <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
          {canApprove && (
            <Button disabled={decide.isPending} onClick={approve}>
              {decide.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
              Setujui ({side})
            </Button>
          )}
          {canReject && (
            <Button variant="outline" disabled={decide.isPending} onClick={onReject}>
              Tolak
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

export function ApprovalsPage() {
  const { user } = useAuth();
  const [filters, setFilters] = useUrlFilters({ status: 'PENDING' });
  const status = (
    TABS.some((t) => t.value === filters.status) ? filters.status : 'PENDING'
  ) as CorrectionStatus;
  const inbox = useInbox(status);
  const [rejecting, setRejecting] = useState<CorrectionDto | null>(null);
  const side: ApprovalSide | null =
    user?.role === 'HR_ADMIN' ? 'HR' : user?.role === 'IT_ADMIN' ? 'IT' : null;
  const tab = TABS.find((t) => t.value === status)!;

  return (
    <div className="w-full max-w-3xl">
      <PageHeader eyebrow="Koreksi absensi" title="Persetujuan">
        Koreksi diterapkan setelah disetujui HR dan IT oleh dua orang berbeda. Kamu menyetujui sisi{' '}
        {side ?? '—'}.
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
            <Skeleton className="h-56 rounded-xl" />
            <Skeleton className="h-56 rounded-xl" />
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
            {inbox.data.map((correction) => (
              <CorrectionCard
                key={correction.id}
                correction={correction}
                side={side}
                isOwn={correction.employee.id === user?.employeeId}
                onReject={() => setRejecting(correction)}
              />
            ))}
          </div>
        )}
      </div>

      <RejectDialog correction={rejecting} onClose={() => setRejecting(null)} />
    </div>
  );
}
