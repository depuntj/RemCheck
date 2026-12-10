import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from 'cn';
import type { CorrectionDto, CorrectionStatus } from '@remcheck/contracts';
import { ApprovalTimeline } from '@/components/ApprovalTimeline';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { messageFor } from '@/lib/errors';
import { formatWibDate, formatWibTime } from '@/lib/wib';
import { useMyCorrections } from './queries';

const STATUS: Record<CorrectionStatus, { label: string; tone: string }> = {
  PENDING: { label: 'Menunggu', tone: 'bg-late/14 text-late' },
  APPROVED: { label: 'Diterapkan', tone: 'bg-ontime/12 text-ontime' },
  REJECTED: { label: 'Ditolak', tone: 'bg-missing/12 text-missing' },
};

const clock = (iso: string | null) => (iso ? formatWibTime(iso) : '—');

function TimeChange({
  label,
  current,
  proposed,
}: {
  label: string;
  current: string | null;
  proposed: string | null;
}) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 flex items-center gap-1.5 font-semibold tabular">
        {proposed ? (
          <>
            <span className="font-normal text-muted-foreground line-through">{clock(current)}</span>
            <ArrowRight className="size-3.5 text-muted-foreground" aria-label="menjadi" />
            {clock(proposed)}
          </>
        ) : (
          <span>
            {clock(current)} <span className="font-normal text-muted-foreground">(tetap)</span>
          </span>
        )}
      </dd>
    </div>
  );
}

function CorrectionCard({ correction }: { correction: CorrectionDto }) {
  const status = STATUS[correction.status];
  return (
    <li className="rounded-xl border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold">{formatWibDate(correction.workDate)}</h2>
        <span
          className={cn(
            'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold',
            status.tone,
          )}
        >
          {status.label}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        <TimeChange
          label="Masuk"
          current={correction.current.checkInAt}
          proposed={correction.proposedCheckInAt}
        />
        <TimeChange
          label="Pulang"
          current={correction.current.checkOutAt}
          proposed={correction.proposedCheckOutAt}
        />
      </dl>
      <ApprovalTimeline correction={correction} className="mt-5 border-t pt-5" />
    </li>
  );
}

export function CorrectionsPage() {
  const corrections = useMyCorrections();

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-10 lg:max-w-5xl lg:px-10 lg:[&>*]:max-w-2xl">
      <p className="text-sm font-medium text-muted-foreground">Pengajuan saya</p>
      <h1 className="text-2xl font-bold tracking-tight">Koreksi absensi</h1>

      <div className="mt-6" aria-busy={corrections.isPending}>
        {corrections.isPending && (
          <div className="space-y-3">
            <Skeleton className="h-48 rounded-xl" />
            <Skeleton className="h-48 rounded-xl" />
          </div>
        )}

        {corrections.isError && (
          <div className="rounded-xl border px-5 py-12 text-center">
            <p role="alert" className="text-sm text-missing">
              {messageFor(
                corrections.error instanceof ApiError ? corrections.error.code : 'INTERNAL',
              )}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => void corrections.refetch()}
            >
              Coba lagi
            </Button>
          </div>
        )}

        {corrections.isSuccess && corrections.data.length === 0 && (
          <div className="rounded-xl border border-dashed px-5 py-12 text-center">
            <p className="font-semibold">Belum ada pengajuan koreksi</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Jam absen yang salah bisa diajukan koreksinya dari riwayat.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link to="/riwayat">Buka riwayat</Link>
            </Button>
          </div>
        )}

        {corrections.isSuccess && corrections.data.length > 0 && (
          <ul className="space-y-3">
            {corrections.data.map((correction) => (
              <CorrectionCard key={correction.id} correction={correction} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
