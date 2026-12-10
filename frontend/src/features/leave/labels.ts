import type { LeaveStatus, LeaveType } from '@remcheck/contracts';

export const LEAVE_TYPE_LABEL: Record<LeaveType, string> = {
  ANNUAL: 'Cuti tahunan',
  SICK: 'Sakit',
  PERSONAL: 'Izin',
};

export const LEAVE_STATUS: Record<LeaveStatus, { label: string; tone: string }> = {
  PENDING: { label: 'Menunggu HR', tone: 'bg-late/14 text-late' },
  APPROVED: { label: 'Disetujui', tone: 'bg-ontime/12 text-ontime' },
  REJECTED: { label: 'Ditolak', tone: 'bg-missing/12 text-missing' },
  CANCELLED: { label: 'Dibatalkan', tone: 'bg-muted text-muted-foreground' },
};

// Leave dates are calendar dates, so they are formatted in UTC to stay on the same day.
const dayMonth = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const year = (date: string) => date.slice(0, 4);
const short = (date: string) => dayMonth.format(new Date(`${date}T00:00:00Z`));

/** "Sen, 14 Des 2026" or "Sen, 14 Des – Rab, 16 Des 2026"; a request never spans two years. */
export function formatLeaveRange(startDate: string, endDate: string): string {
  if (startDate === endDate) return `${short(startDate)} ${year(startDate)}`;
  return `${short(startDate)} – ${short(endDate)} ${year(endDate)}`;
}

export const workdayCount = (days: number) => `${days} hari kerja`;
