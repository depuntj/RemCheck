import type {
  EmployeeDto,
  AttendanceDto,
  AttendanceStatus,
  CorrectionDto,
  LeaveDto,
  Schedule,
  TodayView,
} from '@remcheck/contracts';

export const REGULER: Schedule = {
  windowStart: 7 * 60,
  windowEnd: 18 * 60,
  minWorkMinutes: 480,
  toleranceMinutes: 15,
};

export const status = (overrides: Partial<AttendanceStatus> = {}): AttendanceStatus => ({
  late: false,
  shortHours: false,
  missingCheckout: false,
  corrected: false,
  overtime: null,
  ...overrides,
});

export function record(overrides: Partial<AttendanceDto> = {}): AttendanceDto {
  return {
    id: 'a1',
    employeeId: 'e1',
    workDate: '2026-12-09',
    dayType: 'WORKDAY',
    schedule: REGULER,
    checkIn: {
      at: '2026-12-09T01:05:00Z',
      photoUrl: '/api/attendance/a1/photos/in',
      lat: -6.2,
      lng: 106.8,
      accuracyM: 12,
    },
    checkOut: null,
    workedMinutes: 0,
    hasLocation: { checkIn: true, checkOut: false },
    status: status(),
    overtimeReview: null,
    ...overrides,
  };
}

export function today(overrides: Partial<TodayView> = {}): TodayView {
  return {
    workDate: '2026-12-09',
    dayType: 'WORKDAY',
    schedule: REGULER,
    scheduleName: 'Reguler',
    locationRequired: true,
    record: null,
    state: 'NOT_STARTED',
    leave: null,
    ...overrides,
  };
}

export function correction(overrides: Partial<CorrectionDto> = {}): CorrectionDto {
  return {
    id: 'c1',
    attendanceId: 'a1',
    workDate: '2026-12-08',
    employee: {
      id: 'e1',
      employeeNumber: 'DX-0007',
      fullName: 'Dimas Saputra',
      departmentId: 'd1',
      departmentName: 'Marketing',
      positionName: 'Marketing Specialist',
      isDeleted: false,
    },
    requestedBy: 'u7',
    reason: 'Lupa absen pulang',
    current: { checkInAt: '2026-12-08T01:10:00Z', checkOutAt: null },
    proposedCheckInAt: null,
    proposedCheckOutAt: '2026-12-08T10:00:00Z',
    status: 'PENDING',
    hrApprovedBy: null,
    hrApprovedAt: null,
    itApprovedBy: null,
    itApprovedAt: null,
    rejectedBy: null,
    rejectedAt: null,
    rejectionNote: null,
    appliedAt: null,
    createdAt: '2026-12-09T01:15:00Z',
    awaiting: ['HR', 'IT'],
    canDecide: false,
    ...overrides,
  };
}

export function employee(overrides: Partial<EmployeeDto> = {}): EmployeeDto {
  return {
    id: 'e7',
    employeeNumber: 'DX-0007',
    fullName: 'Dimas Saputra',
    email: 'dimas@remcheck.test',
    phone: null,
    department: { id: 'd1', name: 'Marketing' },
    position: { id: 'p1', name: 'Marketing Specialist' },
    scheduleMode: 'NAMED',
    scheduleId: 's1',
    scheduleName: 'Reguler',
    schedule: REGULER,
    locationRequired: false,
    annualLeaveDays: 12,
    hireDate: '2024-03-01',
    ...overrides,
  };
}

export function leave(overrides: Partial<LeaveDto> = {}): LeaveDto {
  return {
    id: 'l1',
    employee: correction().employee,
    type: 'ANNUAL',
    startDate: '2026-12-14',
    endDate: '2026-12-16',
    days: 3,
    reason: 'Pulang kampung untuk acara keluarga',
    status: 'PENDING',
    decidedBy: null,
    decidedAt: null,
    decisionNote: null,
    createdAt: '2026-12-09T02:00:00Z',
    canDecide: false,
    canCancel: false,
    ...overrides,
  };
}
