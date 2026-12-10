import type { AttendanceRow, AttendanceStatus, YearlyReport } from '@remcheck/contracts';
import { wibMinuteOfDay } from '@remcheck/common';

export const CSV_HEADER = 'Tanggal,NIK,Nama,Departemen,Masuk,Pulang,Status,Lokasi';

const OVERTIME_LABEL = {
  PENDING: 'Lembur menunggu',
  APPROVED: 'Lembur disetujui',
  REJECTED: 'Lembur ditolak',
} as const;

function cell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** User-entered text could open as a spreadsheet formula; a leading quote keeps it text. */
function textCell(value: string): string {
  return cell(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);
}

function clock(iso: string | undefined): string {
  if (!iso) return '';
  const minutes = wibMinuteOfDay(new Date(iso));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function statusLabel(status: AttendanceStatus): string {
  const labels = [
    status.late && 'Terlambat',
    status.shortHours && 'Jam kurang',
    status.missingCheckout && 'Tidak absen pulang',
    status.corrected && 'Dikoreksi',
    status.overtime && OVERTIME_LABEL[status.overtime],
  ].filter((label): label is string => Boolean(label));
  return labels.length ? labels.join('; ') : 'Tepat waktu';
}

function location({ lat, lng }: AttendanceRow['checkIn']): string {
  return lat === null || lng === null ? '' : `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

/** Excel-friendly CSV: UTF-8 BOM, CRLF line endings, times in WIB. */
export function toCsv(rows: AttendanceRow[]): string {
  const body = rows.map((row) =>
    [
      row.workDate,
      textCell(row.employee.employeeNumber),
      textCell(row.employee.fullName),
      textCell(row.employee.departmentName),
      clock(row.checkIn.at),
      clock(row.checkOut?.at),
      cell(statusLabel(row.status)),
      cell(location(row.checkIn)),
    ].join(','),
  );
  return `﻿${[CSV_HEADER, ...body].join('\r\n')}\r\n`;
}

export const YEARLY_CSV_HEADER =
  'NIK,Nama,Departemen,Hari kerja,Hadir,Terlambat,Kurang jam,Belum absen pulang,Tanpa keterangan,Cuti tahunan,Sakit,Izin,Lembur,Total jam kerja';

function hours(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

/** One totals row per employee; the monthly split stays on screen. */
export function yearlyCsv(report: YearlyReport): string {
  const body = report.rows.map(({ employee, totals: t }) =>
    [
      textCell(employee.employeeNumber),
      textCell(employee.fullName),
      textCell(employee.departmentName),
      t.workdays,
      t.present,
      t.late,
      t.shortHours,
      t.missingCheckout,
      t.absent,
      t.annualLeave,
      t.sickLeave,
      t.personalLeave,
      t.overtimeDays,
      hours(t.workedMinutes),
    ].join(','),
  );
  return `﻿${[YEARLY_CSV_HEADER, ...body].join('\r\n')}\r\n`;
}
