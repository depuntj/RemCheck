import type { YearTally } from '@remcheck/contracts';

export const MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export type Tone = 'late' | 'missing' | 'overtime';

export interface Measure {
  key: keyof YearTally;
  label: string;
  /** Spelled out for screen readers and on hover where the header is abbreviated. */
  title?: string;
  /** Coloured when not zero, so the days that need a look stand out. */
  tone?: Tone;
}

export const ATTENDANCE: Measure[] = [
  { key: 'workdays', label: 'Hari kerja' },
  { key: 'present', label: 'Hadir' },
  { key: 'late', label: 'Telat', title: 'Terlambat', tone: 'late' },
  { key: 'shortHours', label: 'Kurang jam', tone: 'late' },
  { key: 'absent', label: 'Alpa', title: 'Tanpa keterangan', tone: 'missing' },
];

export const LEAVE: Measure[] = [
  { key: 'annualLeave', label: 'Cuti', title: 'Cuti tahunan' },
  { key: 'sickLeave', label: 'Sakit' },
  { key: 'personalLeave', label: 'Izin' },
];

export const MEASURES: Measure[] = [
  ...ATTENDANCE,
  ...LEAVE,
  { key: 'overtimeDays', label: 'Lembur', tone: 'overtime' },
];

export const TONE: Record<Tone, string> = {
  late: 'font-semibold text-late',
  missing: 'font-semibold text-missing',
  overtime: 'font-semibold text-overtime',
};

export const hours = (minutes: number) => `${Math.floor(minutes / 60).toLocaleString('id-ID')} j`;
