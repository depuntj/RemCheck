import type { AttendanceDto, Evidence } from '@remcheck/contracts';
import { isMissingCheckout, wibMinuteOfDay } from '@remcheck/common';
import type { Attendance } from '../entities.js';

const toNumber = (value: string | null) => (value === null ? null : Number(value));

function evidence(
  id: string,
  side: 'in' | 'out',
  at: Date,
  photo: string | null,
  lat: string | null,
  lng: string | null,
  accuracyM: number | null,
): Evidence {
  return {
    at: at.toISOString(),
    photoUrl: photo === null ? null : `/api/attendance/${id}/photos/${side}`,
    lat: toNumber(lat),
    lng: toNumber(lng),
    accuracyM,
  };
}

/** Minutes between the later of check-in and window start, and check-out; raw span off-schedule. */
export function workedMinutes(a: Attendance): number | null {
  if (!a.checkOutAt) return null;
  const end = wibMinuteOfDay(a.checkOutAt);
  const checkIn = wibMinuteOfDay(a.checkInAt);
  const start = a.dayType === 'WORKDAY' ? Math.max(checkIn, a.windowStart) : checkIn;
  return Math.max(0, end - start);
}

export function toAttendanceDto(a: Attendance, today: string): AttendanceDto {
  return {
    id: a.id,
    employeeId: a.employeeId,
    workDate: a.workDate,
    dayType: a.dayType,
    schedule: {
      windowStart: a.windowStart,
      windowEnd: a.windowEnd,
      minWorkMinutes: a.minWorkMinutes,
      toleranceMinutes: a.toleranceMinutes,
    },
    checkIn: evidence(
      a.id,
      'in',
      a.checkInAt,
      a.checkInPhoto,
      a.checkInLat,
      a.checkInLng,
      a.checkInAccuracyM,
    ),
    checkOut: a.checkOutAt
      ? evidence(
          a.id,
          'out',
          a.checkOutAt,
          a.checkOutPhoto,
          a.checkOutLat,
          a.checkOutLng,
          a.checkOutAccuracyM,
        )
      : null,
    workedMinutes: workedMinutes(a),
    hasLocation: { checkIn: a.checkInLat !== null, checkOut: a.checkOutLat !== null },
    status: {
      late: a.isLate,
      shortHours: a.isShortHours,
      missingCheckout: isMissingCheckout(a.workDate, a.checkOutAt, today),
      corrected: a.isCorrected,
      overtime: a.overtimeStatus,
    },
    overtimeReview:
      a.overtimeReviewedBy && a.overtimeReviewedAt
        ? {
            reviewedBy: a.overtimeReviewedBy,
            reviewedAt: a.overtimeReviewedAt.toISOString(),
            note: a.overtimeNote,
          }
        : null,
  };
}
