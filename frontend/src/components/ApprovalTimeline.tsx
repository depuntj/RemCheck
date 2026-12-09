import { cn } from 'cn';
import type { ApprovalSide, CorrectionDto } from '@remcheck/contracts';
import { formatWibShort } from '@/lib/wib';

type Mark = 'done' | 'waiting' | 'skipped' | 'rejected';

interface Step {
  title: string;
  detail?: string | null;
  at?: string | null;
  mark: Mark;
}

const DOT: Record<Mark, string> = {
  done: 'border-ontime bg-ontime',
  waiting: 'border-muted-foreground bg-background',
  skipped: 'border-border bg-muted',
  rejected: 'border-missing bg-missing',
};

function sideStep(correction: CorrectionDto, side: ApprovalSide): Step {
  const at = side === 'HR' ? correction.hrApprovedAt : correction.itApprovedAt;
  if (at) return { title: `Disetujui ${side}`, at, mark: 'done' };
  if (correction.status === 'PENDING') {
    return { title: `Menunggu persetujuan ${side}`, mark: 'waiting' };
  }
  return { title: `Tanpa persetujuan ${side}`, mark: 'skipped' };
}

function outcomeStep(correction: CorrectionDto): Step {
  switch (correction.status) {
    case 'APPROVED':
      return { title: 'Diterapkan ke absensi', at: correction.appliedAt, mark: 'done' };
    case 'REJECTED':
      return {
        title: 'Ditolak',
        at: correction.rejectedAt,
        detail: correction.rejectionNote,
        mark: 'rejected',
      };
    default:
      return { title: 'Belum diterapkan', mark: 'waiting' };
  }
}

export function ApprovalTimeline({
  correction,
  className,
}: {
  correction: CorrectionDto;
  className?: string;
}) {
  const steps: Step[] = [
    {
      title: `Diajukan oleh ${correction.employee.fullName}`,
      detail: correction.reason,
      at: correction.createdAt,
      mark: 'done',
    },
    sideStep(correction, 'HR'),
    sideStep(correction, 'IT'),
    outcomeStep(correction),
  ];

  return (
    <ol aria-label="Alur persetujuan" className={cn('relative', className)}>
      {steps.map((step, index) => (
        <li key={index} className="relative flex gap-3 pb-5 last:pb-0">
          {index < steps.length - 1 && (
            <span aria-hidden className="absolute top-4 bottom-0 left-[5px] w-px bg-border" />
          )}
          <span
            aria-hidden
            className={cn(
              'relative mt-1.5 size-[11px] shrink-0 rounded-full border-2',
              DOT[step.mark],
            )}
          />
          <div className="min-w-0">
            <p
              className={cn(
                'text-sm font-medium',
                step.mark === 'waiting' && 'text-muted-foreground',
                step.mark === 'rejected' && 'text-missing',
              )}
            >
              {step.title}
              {step.at && (
                <time dateTime={step.at} className="ml-2 font-normal text-muted-foreground">
                  {formatWibShort(step.at)}
                </time>
              )}
            </p>
            {step.detail && (
              <p className="mt-0.5 text-sm break-words text-muted-foreground">{step.detail}</p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
