import { describe, expect, it } from 'vitest';
import type { Attendance } from '../entities.js';
import { toAttendanceDto } from './attendance.mapper.js';

const base = {
  id: 'a1',
  employeeId: 'e1',
  workDate: '2026-12-08',
  dayType: 'WORKDAY',
  windowStart: 420,
  windowEnd: 1080,
  minWorkMinutes: 180,
  toleranceMinutes: 15,
  checkInAt: new Date('2026-12-08T01:00:00Z'),
  checkInPhoto: '2026/12/in.jpg',
  checkInLat: null,
  checkInLng: null,
  checkInAccuracyM: null,
  checkOutAt: new Date('2026-12-08T10:00:00Z'),
  checkOutPhoto: '2026/12/out.jpg',
  checkOutLat: null,
  checkOutLng: null,
  checkOutAccuracyM: null,
  isLate: false,
  isShortHours: false,
  isCorrected: false,
  overtimeStatus: null,
  overtimeReviewedBy: null,
  overtimeReviewedAt: null,
  overtimeNote: null,
} as unknown as Attendance;

describe('toAttendanceDto', () => {
  it('links each stored photo', () => {
    const dto = toAttendanceDto(base, '2026-12-09');
    expect(dto.checkIn.photoUrl).toBe('/api/attendance/a1/photos/in');
    expect(dto.checkOut?.photoUrl).toBe('/api/attendance/a1/photos/out');
  });

  it('gives no photo link for a check-out that a correction added', () => {
    const dto = toAttendanceDto(
      { ...base, checkOutPhoto: null, isCorrected: true } as Attendance,
      '2026-12-09',
    );
    expect(dto.checkOut?.photoUrl).toBeNull();
  });
});
