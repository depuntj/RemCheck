import { cn } from 'cn';
import type { AttendanceStatus, DayType } from '@remcheck/contracts';

type Tone = 'ontime' | 'late' | 'missing' | 'overtime' | 'neutral';

const TONE: Record<Tone, string> = {
  ontime: 'bg-ontime/12 text-ontime',
  late: 'bg-late/14 text-late',
  missing: 'bg-missing/12 text-missing',
  overtime: 'bg-overtime/12 text-overtime',
  neutral: 'bg-muted text-muted-foreground',
};

const OVERTIME_LABEL = {
  PENDING: 'Lembur',
  APPROVED: 'Lembur disetujui',
  REJECTED: 'Lembur ditolak',
};

interface Flag {
  label: string;
  tone: Tone;
}

export function statusFlags(
  status: AttendanceStatus,
  dayType: DayType = 'WORKDAY',
  locationMissing = false,
): Flag[] {
  const flags: Flag[] = [];
  if (dayType === 'HOLIDAY') flags.push({ label: 'Hari libur', tone: 'neutral' });
  if (dayType === 'WEEKEND') flags.push({ label: 'Akhir pekan', tone: 'neutral' });
  if (status.late) flags.push({ label: 'Terlambat', tone: 'late' });
  if (status.shortHours) flags.push({ label: 'Kurang jam', tone: 'late' });
  if (status.missingCheckout) flags.push({ label: 'Tidak checkout', tone: 'missing' });
  if (status.overtime) flags.push({ label: OVERTIME_LABEL[status.overtime], tone: 'overtime' });
  if (status.corrected) flags.push({ label: 'Dikoreksi', tone: 'overtime' });
  if (locationMissing) flags.push({ label: 'Lokasi tidak tersedia', tone: 'neutral' });
  if (dayType === 'WORKDAY' && !status.late && !status.shortHours && !status.missingCheckout) {
    flags.unshift({ label: 'Tepat waktu', tone: 'ontime' });
  }
  return flags;
}

export function StatusBadge({
  status,
  dayType,
  locationMissing,
  className,
}: {
  status: AttendanceStatus;
  dayType?: DayType;
  locationMissing?: boolean;
  className?: string;
}) {
  return (
    <ul className={cn('flex flex-wrap gap-1.5', className)} aria-label="Status">
      {statusFlags(status, dayType, locationMissing).map((flag) => (
        <li
          key={flag.label}
          className={cn(
            'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
            TONE[flag.tone],
          )}
        >
          {flag.label}
        </li>
      ))}
    </ul>
  );
}
