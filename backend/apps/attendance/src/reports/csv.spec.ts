import { describe, expect, it } from 'vitest';
import type { AttendanceRow } from '@remcheck/contracts';
import { CSV_HEADER, toCsv, YEARLY_CSV_HEADER, yearlyCsv } from './csv.js';

function row(overrides: Partial<AttendanceRow> = {}): AttendanceRow {
  return {
    id: 'a1',
    employeeId: 'e1',
    workDate: '2026-12-09',
    dayType: 'WORKDAY',
    schedule: { windowStart: 420, windowEnd: 1080, minWorkMinutes: 480, toleranceMinutes: 15 },
    checkIn: {
      at: '2026-12-09T01:05:00.000Z',
      photoUrl: '',
      lat: -6.2088,
      lng: 106.8456,
      accuracyM: 20,
    },
    checkOut: {
      at: '2026-12-09T10:30:00.000Z',
      photoUrl: '',
      lat: null,
      lng: null,
      accuracyM: null,
    },
    workedMinutes: 565,
    hasLocation: { checkIn: true, checkOut: false },
    status: {
      late: false,
      shortHours: false,
      missingCheckout: false,
      corrected: false,
      overtime: null,
    },
    overtimeReview: null,
    employee: {
      id: 'e1',
      employeeNumber: 'DX-0001',
      fullName: 'Sari Wulandari',
      departmentId: 'd1',
      departmentName: 'Finance',
      positionName: 'Accountant',
      isDeleted: false,
    },
    ...overrides,
  };
}

const lines = (csv: string) => csv.replace(/^﻿/, '').trimEnd().split('\r\n');

describe('toCsv', () => {
  it('starts with a BOM and the Indonesian header', () => {
    const csv = toCsv([]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(lines(csv)).toEqual([CSV_HEADER]);
    expect(CSV_HEADER).toBe('Tanggal,NIK,Nama,Departemen,Masuk,Pulang,Status,Lokasi');
  });

  it('writes times in WIB and the check-in location', () => {
    expect(lines(toCsv([row()]))[1]).toBe(
      '2026-12-09,DX-0001,Sari Wulandari,Finance,08:05,17:30,Tepat waktu,"-6.208800, 106.845600"',
    );
  });

  it('quotes a name containing a comma and doubles its quotes', () => {
    const employee = { ...row().employee, fullName: 'Budi "Bud", S.Kom' };
    expect(lines(toCsv([row({ employee })]))[1]).toContain('"Budi ""Bud"", S.Kom"');
  });

  it('neutralises cells that a spreadsheet would run as a formula', () => {
    const employee = { ...row().employee, fullName: '=HYPERLINK("x")' };
    expect(lines(toCsv([row({ employee })]))[1]).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('lists every flag that applies and blanks a missing check-out', () => {
    const line = lines(
      toCsv([
        row({
          checkOut: null,
          workedMinutes: null,
          hasLocation: { checkIn: false, checkOut: false },
          checkIn: { ...row().checkIn, lat: null, lng: null },
          status: {
            late: true,
            shortHours: null,
            missingCheckout: true,
            corrected: true,
            overtime: 'PENDING',
          },
        }),
      ]),
    )[1];
    expect(line).toBe(
      '2026-12-09,DX-0001,Sari Wulandari,Finance,08:05,,Terlambat; Tidak absen pulang; Dikoreksi; Lembur menunggu,',
    );
  });
});

describe('yearlyCsv', () => {
  const tally = {
    workdays: 240,
    present: 220,
    late: 4,
    shortHours: 2,
    missingCheckout: 1,
    absent: 3,
    annualLeave: 12,
    sickLeave: 4,
    personalLeave: 1,
    overtimeDays: 2,
    workedMinutes: 105_605,
  };

  it('writes one totals row per employee with hours as H:MM', () => {
    const csv = yearlyCsv({
      year: 2026,
      through: '2026-12-10',
      rows: [
        {
          employee: {
            id: 'e1',
            employeeNumber: 'DX-0005',
            fullName: '=Budi, S.',
            departmentId: 'd1',
            departmentName: 'Finance',
            positionName: 'Accountant',
            isDeleted: false,
          },
          totals: tally,
          months: [],
        },
      ],
    });
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines[0]).toBe(YEARLY_CSV_HEADER);
    expect(lines[1]).toBe(`DX-0005,"'=Budi, S.",Finance,240,220,4,2,1,3,12,4,1,2,1760:05`);
  });
});
