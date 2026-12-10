import { LoaderCircle, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { cn } from 'cn';
import type { LeaveBalance, LeaveDto } from '@remcheck/contracts';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { messageFor } from '@/lib/errors';
import { formatWibDate } from '@/lib/wib';
import { LEAVE_STATUS, LEAVE_TYPE_LABEL, formatLeaveRange, workdayCount } from './labels';
import { LeaveRequestDialog } from './LeaveRequestDialog';
import { useCancelLeave, useMyLeave } from './queries';

const errorText = (error: unknown) =>
  messageFor(error instanceof ApiError ? error.code : 'INTERNAL');

function Balance({ balance }: { balance: LeaveBalance }) {
  const usedShare = Math.min(100, (balance.used / balance.allowance) * 100);
  const pendingShare = Math.min(100 - usedShare, (balance.pending / balance.allowance) * 100);
  return (
    <section
      aria-labelledby="balance-heading"
      className="rounded-xl bg-ink songket-field p-5 text-ink-foreground lg:sticky lg:top-10"
    >
      <h2 id="balance-heading" className="text-sm font-medium text-ink-muted">
        Sisa cuti tahunan {balance.year}
      </h2>
      <p className="mt-1 font-display text-5xl font-semibold tracking-tight tabular">
        {balance.remaining}
        <span className="ml-1.5 text-base font-medium text-ink-muted">
          dari {balance.allowance} hari
        </span>
      </p>
      <div aria-hidden className="mt-4 flex h-2 overflow-hidden rounded-full bg-white/12">
        <div className="bg-gold" style={{ width: `${usedShare}%` }} />
        <div className="bg-late" style={{ width: `${pendingShare}%` }} />
      </div>
      <p className="mt-2 text-sm text-ink-muted tabular">
        {balance.used} hari terpakai
        {balance.pending > 0 && ` · ${balance.pending} hari menunggu persetujuan`}
      </p>
    </section>
  );
}

function LeaveCard({ leave }: { leave: LeaveDto }) {
  const cancel = useCancelLeave();
  const status = LEAVE_STATUS[leave.status];
  const withdraw = () =>
    cancel.mutate(leave.id, {
      onSuccess: () => toast.success('Pengajuan cuti dibatalkan.'),
      onError: (error) => toast.error(errorText(error)),
    });

  return (
    <li className="rounded-xl border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{formatLeaveRange(leave.startDate, leave.endDate)}</h3>
          <p className="text-sm text-muted-foreground">
            {LEAVE_TYPE_LABEL[leave.type]} · {workdayCount(leave.days)}
          </p>
        </div>
        <span
          className={cn(
            'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold',
            status.tone,
          )}
        >
          {status.label}
        </span>
      </div>
      <p className="mt-3 text-sm">{leave.reason}</p>
      {leave.decidedAt && leave.status !== 'CANCELLED' && (
        <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">
          {leave.status === 'APPROVED' ? 'Disetujui' : 'Ditolak'} HR pada{' '}
          {formatWibDate(leave.decidedAt)}
          {leave.decisionNote && (
            <>
              : <span className="text-foreground">“{leave.decisionNote}”</span>
            </>
          )}
        </p>
      )}
      {leave.canCancel && (
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          disabled={cancel.isPending}
          onClick={withdraw}
        >
          {cancel.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
          Batalkan pengajuan
        </Button>
      )}
    </li>
  );
}

export function MyLeavePage() {
  const leave = useMyLeave();
  const [requesting, setRequesting] = useState(false);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-10 lg:max-w-5xl lg:px-10">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Pengajuan saya</p>
          <h1 className="text-2xl font-bold tracking-tight">Cuti</h1>
        </div>
        <Button onClick={() => setRequesting(true)}>
          <Plus aria-hidden />
          Ajukan cuti
        </Button>
      </div>

      <div
        className="mt-6 space-y-6 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-10 lg:space-y-0"
        aria-busy={leave.isPending}
      >
        {leave.isPending && (
          <>
            <Skeleton className="h-36 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
          </>
        )}

        {leave.isError && (
          <div className="rounded-xl border px-5 py-12 text-center">
            <p role="alert" className="text-sm text-missing">
              {errorText(leave.error)}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => void leave.refetch()}
            >
              Coba lagi
            </Button>
          </div>
        )}

        {leave.isSuccess && (
          <>
            <Balance balance={leave.data.balance} />
            <section aria-labelledby="requests-heading">
              <h2 id="requests-heading" className="mb-3 font-semibold">
                Riwayat pengajuan
              </h2>
              {leave.data.requests.length === 0 ? (
                <p className="rounded-xl border border-dashed px-5 py-12 text-center text-sm text-muted-foreground">
                  Belum ada pengajuan cuti. Cuti, sakit, dan izin diajukan di sini lalu disetujui
                  HR.
                </p>
              ) : (
                <ul className="space-y-3">
                  {leave.data.requests.map((request) => (
                    <LeaveCard key={request.id} leave={request} />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      <LeaveRequestDialog
        open={requesting}
        balance={leave.data?.balance}
        onClose={() => setRequesting(false)}
      />
    </div>
  );
}
