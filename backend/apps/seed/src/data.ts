import type {
  CorrectionStatus,
  DayType,
  LeaveStatus,
  LeaveType,
  OvertimeStatus,
  Role,
  Schedule,
} from '@remcheck/contracts';
import { ANNUAL_LEAVE_DAYS } from '@remcheck/contracts';
import {
  addDays,
  classifyDay,
  isLate,
  isShortHours,
  latestOnTimeStart,
  overtimeStatusFor,
  wibDayOfWeek,
  wibMinuteOfDay,
  wibToUtc,
} from '@remcheck/common';

export interface SeedDepartment {
  id: string;
  name: string;
  code: string;
}

export interface SeedPosition {
  id: string;
  name: string;
  departmentId: string;
}

export interface SeedSchedule extends Schedule {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface SeedEmployee {
  id: string;
  employeeNumber: string;
  fullName: string;
  email: string;
  phone: string;
  departmentId: string;
  positionId: string;
  scheduleId: string | null;
  customSchedule: Schedule | null;
  locationRequired: boolean;
  annualLeaveDays: number;
  hireDate: string;
}

export interface SeedAccount {
  id: string;
  employeeId: string;
  email: string;
  fullName: string;
  role: Role;
}

export interface SeedHoliday {
  id: string;
  /** Annual holidays are stored under the year 2000; only the month and day count. */
  date: string;
  name: string;
  isAnnual: boolean;
}

export interface SeedAttendance extends Schedule {
  id: string;
  employeeId: string;
  workDate: string;
  dayType: DayType;
  checkInAt: Date;
  checkInPhoto: string;
  checkInLat: string | null;
  checkInLng: string | null;
  checkInAccuracyM: number | null;
  checkOutAt: Date | null;
  checkOutPhoto: string | null;
  checkOutLat: string | null;
  checkOutLng: string | null;
  checkOutAccuracyM: number | null;
  isLate: boolean;
  isShortHours: boolean | null;
  isCorrected: boolean;
  overtimeStatus: OvertimeStatus | null;
  overtimeReviewedBy: string | null;
  overtimeReviewedAt: Date | null;
  overtimeNote: string | null;
}

export interface SeedCorrection {
  id: string;
  attendanceId: string;
  requestedBy: string;
  reason: string;
  proposedCheckInAt: Date | null;
  proposedCheckOutAt: Date | null;
  status: CorrectionStatus;
  hrApprovedBy: string | null;
  hrApprovedAt: Date | null;
  itApprovedBy: string | null;
  itApprovedAt: Date | null;
  appliedAt: Date | null;
  createdAt: Date;
}

export interface SeedRevision {
  id: string;
  attendanceId: string;
  correctionId: string;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  changedAt: Date;
}

export interface SeedLeave {
  id: string;
  employeeId: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  decidedBy: string | null;
  decidedAt: Date | null;
  decisionNote: string | null;
  createdAt: Date;
}

export interface Seed {
  departments: SeedDepartment[];
  positions: SeedPosition[];
  schedules: SeedSchedule[];
  employees: SeedEmployee[];
  accounts: SeedAccount[];
  holidays: SeedHoliday[];
  attendances: SeedAttendance[];
  corrections: SeedCorrection[];
  revisions: SeedRevision[];
  leave: SeedLeave[];
}

const HISTORY_DAYS = 14;

/** A stable UUID-shaped id, so reseeding produces the same rows. */
function idFactory(namespace: number) {
  let next = 0;
  return () => {
    next += 1;
    const ns = namespace.toString(16).padStart(8, '0');
    return `${ns}-0000-4000-8000-${next.toString(16).padStart(12, '0')}`;
  };
}

const DEPARTMENTS: [name: string, code: string, positions: string[]][] = [
  ['Finance', 'FIN', ['Accountant', 'Finance Manager']],
  ['HR', 'HR', ['HR Generalist', 'HR Manager']],
  ['IT', 'IT', ['IT Support', 'Software Engineer']],
  ['PA (Personal Assistant)', 'PA', ['Personal Assistant']],
  ['Marketing', 'MKT', ['Marketing Specialist', 'Content Writer']],
  ['Operations', 'OPS', ['Operations Staff', 'Operations Lead']],
];

const SCHEDULES: [name: string, minWorkMinutes: number, isDefault: boolean][] = [
  ['Reguler', 480, true],
  ['Fleksibel', 360, false],
  ['Part-time', 180, false],
];

type ScheduleChoice = 'Reguler' | 'Fleksibel' | 'Part-time' | 'custom';

const PEOPLE: [
  name: string,
  email: string,
  department: string,
  position: string,
  role: Role,
  schedule: ScheduleChoice,
  locationRequired: boolean,
][] = [
  ['Rizky Pratama', 'it1@remcheck.test', 'IT', 'Software Engineer', 'IT_ADMIN', 'Reguler', true],
  ['Dewi Lestari', 'it2@remcheck.test', 'IT', 'IT Support', 'IT_ADMIN', 'Fleksibel', true],
  ['Sari Wulandari', 'hr1@remcheck.test', 'HR', 'HR Manager', 'HR_ADMIN', 'Reguler', true],
  ['Agus Setiawan', 'hr2@remcheck.test', 'HR', 'HR Generalist', 'HR_ADMIN', 'Reguler', false],
  ['Budi Santoso', 'budi@remcheck.test', 'Finance', 'Accountant', 'EMPLOYEE', 'Reguler', true],
  [
    'Citra Maharani',
    'citra@remcheck.test',
    'Finance',
    'Finance Manager',
    'EMPLOYEE',
    'Reguler',
    true,
  ],
  [
    'Dimas Saputra',
    'dimas@remcheck.test',
    'Marketing',
    'Marketing Specialist',
    'EMPLOYEE',
    'Fleksibel',
    false,
  ],
  ['Eka Putri', 'eka@remcheck.test', 'Marketing', 'Content Writer', 'EMPLOYEE', 'Part-time', true],
  [
    'Fajar Nugroho',
    'fajar@remcheck.test',
    'Operations',
    'Operations Lead',
    'EMPLOYEE',
    'Reguler',
    true,
  ],
  [
    'Gita Anggraini',
    'gita@remcheck.test',
    'Operations',
    'Operations Staff',
    'EMPLOYEE',
    'Reguler',
    true,
  ],
  [
    'Hendra Wijaya',
    'hendra@remcheck.test',
    'Operations',
    'Operations Staff',
    'EMPLOYEE',
    'custom',
    true,
  ],
  [
    'Indah Permata',
    'indah@remcheck.test',
    'PA (Personal Assistant)',
    'Personal Assistant',
    'EMPLOYEE',
    'Reguler',
    true,
  ],
  ['Joko Susilo', 'joko@remcheck.test', 'IT', 'IT Support', 'EMPLOYEE', 'Fleksibel', true],
  ['Kartika Sari', 'kartika@remcheck.test', 'HR', 'HR Generalist', 'EMPLOYEE', 'Reguler', false],
  ['Lukman Hakim', 'lukman@remcheck.test', 'Finance', 'Accountant', 'EMPLOYEE', 'Part-time', true],
  [
    'Maya Kusuma',
    'maya@remcheck.test',
    'Marketing',
    'Marketing Specialist',
    'EMPLOYEE',
    'Reguler',
    true,
  ],
  [
    'Nanda Firmansyah',
    'nanda@remcheck.test',
    'Operations',
    'Operations Staff',
    'EMPLOYEE',
    'Fleksibel',
    true,
  ],
];

const CUSTOM_SCHEDULE: Schedule = {
  windowStart: 8 * 60,
  windowEnd: 17 * 60,
  minWorkMinutes: 480,
  toleranceMinutes: 10,
};

/** Fixed-date national holidays, seeded as annual ones. */
const FIXED_HOLIDAYS: [monthDay: string, name: string][] = [
  ['01-01', 'Tahun Baru Masehi'],
  ['05-01', 'Hari Buruh Internasional'],
  ['06-01', 'Hari Lahir Pancasila'],
  ['08-17', 'Hari Kemerdekaan RI'],
  ['12-25', 'Hari Raya Natal'],
];

/** Small deterministic jitter so the history does not look machine-made. */
const jitter = (a: number, b: number, range: number) => (a * 37 + b * 11) % range;

const JAKARTA = { lat: -6.2088, lng: 106.8456 };

function location(person: number, day: number) {
  return {
    lat: (JAKARTA.lat + (jitter(person, day, 200) - 100) / 2000).toFixed(6),
    lng: (JAKARTA.lng + (jitter(day, person, 200) - 100) / 2000).toFixed(6),
    accuracyM: 8 + jitter(person, day, 50),
  };
}

export function buildSeed(today: string): Seed {
  const year = Number(today.slice(0, 4));
  const holidayId = idFactory(6);
  const holidays: SeedHoliday[] = FIXED_HOLIDAYS.map(([monthDay, name]) => ({
    id: holidayId(),
    date: `2000-${monthDay}`,
    name,
    isAnnual: true,
  }));
  const holidayDates = new Set(
    [year - 1, year, year + 1].flatMap((y) =>
      FIXED_HOLIDAYS.map(([monthDay]) => `${y}-${monthDay}`),
    ),
  );

  const departmentId = idFactory(1);
  const positionId = idFactory(2);
  const departments: SeedDepartment[] = [];
  const positions: SeedPosition[] = [];
  for (const [name, code, titles] of DEPARTMENTS) {
    const department = { id: departmentId(), name, code };
    departments.push(department);
    for (const title of titles) {
      positions.push({ id: positionId(), name: title, departmentId: department.id });
    }
  }

  const scheduleId = idFactory(3);
  const schedules: SeedSchedule[] = SCHEDULES.map(([name, minWorkMinutes, isDefault]) => ({
    id: scheduleId(),
    name,
    windowStart: 7 * 60,
    windowEnd: 18 * 60,
    minWorkMinutes,
    toleranceMinutes: 15,
    isDefault,
  }));

  const employeeId = idFactory(4);
  const accountId = idFactory(5);
  const employees: SeedEmployee[] = [];
  const accounts: SeedAccount[] = [];
  PEOPLE.forEach(([fullName, email, departmentName, title, role, choice, locationRequired], i) => {
    const department = departments.find((d) => d.name === departmentName)!;
    const position = positions.find((p) => p.departmentId === department.id && p.name === title)!;
    const named = schedules.find((s) => s.name === choice) ?? null;
    const employee: SeedEmployee = {
      id: employeeId(),
      employeeNumber: `DX-${String(i + 1).padStart(4, '0')}`,
      fullName,
      email,
      phone: `+62812${String(10_000_000 + i * 734_519).slice(0, 8)}`,
      departmentId: department.id,
      positionId: position.id,
      scheduleId: named?.id ?? null,
      customSchedule: named ? null : CUSTOM_SCHEDULE,
      locationRequired,
      // Managers and leads get a longer allowance, so the seed shows it varies.
      annualLeaveDays: /Manager|Lead/.test(title) ? 15 : ANNUAL_LEAVE_DAYS,
      hireDate: addDays(today, -400 + i * 17),
    };
    employees.push(employee);
    accounts.push({ id: accountId(), employeeId: employee.id, email, fullName, role });
  });

  const scheduleOf = (e: SeedEmployee): Schedule => {
    const { windowStart, windowEnd, minWorkMinutes, toleranceMinutes } =
      e.customSchedule ?? schedules.find((s) => s.id === e.scheduleId)!;
    return { windowStart, windowEnd, minWorkMinutes, toleranceMinutes };
  };
  const userOf = (email: string) => accounts.find((a) => a.email === email)!.id;

  const attendanceId = idFactory(7);
  const photoId = idFactory(8);
  const photoKey = (date: string) =>
    `photos/${date.slice(0, 4)}/${date.slice(5, 7)}/${photoId()}.png`;
  const attendances: SeedAttendance[] = [];

  const days = Array.from({ length: HISTORY_DAYS }, (_, k) => addDays(today, k - HISTORY_DAYS));
  const workdays = days.filter((d) => classifyDay(d, holidayDates) === 'WORKDAY');
  const saturdays = days.filter(
    (d) => wibDayOfWeek(d) === 6 && classifyDay(d, holidayDates) === 'WEEKEND',
  );
  const recentWorkday = (n: number) => workdays[workdays.length - 1 - n];

  function record(
    person: number,
    date: string,
    checkInMinute: number,
    checkOutMinute: number | null,
  ): SeedAttendance {
    const employee = employees[person];
    const schedule = scheduleOf(employee);
    const dayType = classifyDay(date, holidayDates);
    const place = employee.locationRequired ? location(person, workdays.indexOf(date)) : null;
    const leave = employee.locationRequired ? location(workdays.indexOf(date), person) : null;
    return {
      id: attendanceId(),
      employeeId: employee.id,
      workDate: date,
      dayType,
      ...schedule,
      checkInAt: wibToUtc(date, checkInMinute),
      checkInPhoto: photoKey(date),
      checkInLat: place?.lat ?? null,
      checkInLng: place?.lng ?? null,
      checkInAccuracyM: place?.accuracyM ?? null,
      checkOutAt: checkOutMinute === null ? null : wibToUtc(date, checkOutMinute),
      checkOutPhoto: checkOutMinute === null ? null : photoKey(date),
      checkOutLat: checkOutMinute === null ? null : (leave?.lat ?? null),
      checkOutLng: checkOutMinute === null ? null : (leave?.lng ?? null),
      checkOutAccuracyM: checkOutMinute === null ? null : (leave?.accuracyM ?? null),
      isLate: isLate(checkInMinute, schedule, dayType),
      isShortHours:
        checkOutMinute === null
          ? null
          : isShortHours(checkInMinute, checkOutMinute, schedule, dayType),
      isCorrected: false,
      overtimeStatus: overtimeStatusFor(dayType),
      overtimeReviewedBy: null,
      overtimeReviewedAt: null,
      overtimeNote: null,
    };
  }

  /** Who did what, on which recent workday; everyone else follows the usual pattern. */
  const story = new Map<string, 'late' | 'short' | 'missing' | 'absent'>([
    [`4:${recentWorkday(1)}`, 'late'],
    [`5:${recentWorkday(2)}`, 'short'],
    [`6:${recentWorkday(1)}`, 'missing'],
    [`8:${recentWorkday(4)}`, 'missing'],
    [`9:${recentWorkday(0)}`, 'absent'],
  ]);

  workdays.forEach((date, day) => {
    employees.forEach((employee, person) => {
      const schedule = scheduleOf(employee);
      const latest = latestOnTimeStart(schedule);
      const roll = jitter(person, day, 100);
      const kind =
        story.get(`${person}:${date}`) ??
        (roll < 4 ? 'absent' : roll < 14 ? 'late' : roll < 20 ? 'short' : 'normal');
      if (kind === 'absent') return;
      const onTime =
        schedule.windowStart + 20 + ((roll * 7) % Math.max(1, latest - schedule.windowStart - 20));
      const checkIn = kind === 'late' ? latest + 6 + (roll % 40) : Math.min(onTime, latest);
      const start = Math.max(checkIn, schedule.windowStart);
      const checkOut =
        kind === 'missing'
          ? null
          : kind === 'short'
            ? start + schedule.minWorkMinutes - 25 - (roll % 30)
            : Math.min(start + schedule.minWorkMinutes + 5 + (roll % 55), 23 * 60);
      attendances.push(record(person, date, checkIn, checkOut));
    });
  });

  const [overtimeDay] = saturdays;
  if (overtimeDay) {
    const approved = record(8, overtimeDay, 9 * 60 + 5, 13 * 60 + 30);
    Object.assign(approved, {
      overtimeStatus: 'APPROVED',
      overtimeReviewedBy: userOf('hr1@remcheck.test'),
      overtimeReviewedAt: wibToUtc(addDays(overtimeDay, 2), 9 * 60),
      overtimeNote: 'Stock opname gudang',
    });
    attendances.push(approved, record(10, overtimeDay, 10 * 60, 14 * 60 + 15));
  }

  const correctionId = idFactory(9);
  const revisionId = idFactory(10);
  const corrections: SeedCorrection[] = [];
  const revisions: SeedRevision[] = [];
  const recordOf = (person: number, date: string) =>
    attendances.find((r) => r.employeeId === employees[person].id && r.workDate === date)!;

  const fixed = recordOf(8, recentWorkday(4));
  const fixedAt = wibToUtc(recentWorkday(4), 17 * 60 + 10);
  const decidedAt = wibToUtc(addDays(recentWorkday(4), 1), 10 * 60);
  const applied: SeedCorrection = {
    id: correctionId(),
    attendanceId: fixed.id,
    requestedBy: userOf('fajar@remcheck.test'),
    reason: 'Lupa absen pulang, sinyal hilang saat di gudang',
    proposedCheckInAt: null,
    proposedCheckOutAt: fixedAt,
    status: 'APPROVED',
    hrApprovedBy: userOf('hr1@remcheck.test'),
    hrApprovedAt: decidedAt,
    itApprovedBy: userOf('it1@remcheck.test'),
    itApprovedAt: decidedAt,
    appliedAt: decidedAt,
    createdAt: wibToUtc(addDays(recentWorkday(4), 1), 8 * 60 + 30),
  };
  corrections.push(applied);
  revisions.push({
    id: revisionId(),
    attendanceId: fixed.id,
    correctionId: applied.id,
    field: 'check_out_at',
    oldValue: null,
    newValue: fixedAt.toISOString(),
    changedAt: decidedAt,
  });
  Object.assign(fixed, {
    checkOutAt: fixedAt,
    checkOutPhoto: null,
    isShortHours: isShortHours(
      wibMinuteOfDay(fixed.checkInAt),
      wibMinuteOfDay(fixedAt),
      fixed,
      fixed.dayType,
    ),
    isCorrected: true,
  });

  const open = recordOf(6, recentWorkday(1));
  corrections.push({
    id: correctionId(),
    attendanceId: open.id,
    requestedBy: userOf('dimas@remcheck.test'),
    reason: 'Aplikasi tertutup sebelum absen pulang, saya pulang pukul 17.00',
    proposedCheckInAt: null,
    proposedCheckOutAt: wibToUtc(open.workDate, 17 * 60),
    status: 'PENDING',
    hrApprovedBy: null,
    hrApprovedAt: null,
    itApprovedBy: null,
    itApprovedAt: null,
    appliedAt: null,
    createdAt: wibToUtc(recentWorkday(0), 8 * 60 + 15),
  });

  const leaveId = idFactory(11);
  const workingDaysIn = (start: string, end: string) => {
    let count = 0;
    for (let day = start; day <= end; day = addDays(day, 1)) {
      if (classifyDay(day, holidayDates) === 'WORKDAY') count += 1;
    }
    return count;
  };
  const workdayFrom = (start: string) => {
    let day = start;
    while (classifyDay(day, holidayDates) !== 'WORKDAY') day = addDays(day, 1);
    return day;
  };
  const leaveFor = (
    person: number,
    type: LeaveType,
    startDate: string,
    endDate: string,
    reason: string,
    decision: { status: LeaveStatus; note?: string } = { status: 'PENDING' },
  ): SeedLeave => ({
    id: leaveId(),
    employeeId: employees[person].id,
    type,
    startDate,
    endDate,
    days: workingDaysIn(startDate, endDate),
    reason,
    status: decision.status,
    decidedBy: decision.status === 'PENDING' ? null : userOf('hr1@remcheck.test'),
    // Requested and decided in the past, whatever the dates of the leave itself.
    decidedAt: decision.status === 'PENDING' ? null : wibToUtc(addDays(today, -2), 10 * 60),
    decisionNote: decision.note ?? null,
    createdAt: wibToUtc(addDays(today, -3), 9 * 60),
  });
  // Today's leave has no attendance behind it: the seed writes none for today.
  const passportDay = workdayFrom(addDays(today, 3));
  const leave = [
    leaveFor(9, 'ANNUAL', today, addDays(today, 4), 'Mengantar orang tua berobat ke Solo', {
      status: 'APPROVED',
      note: 'Semoga lekas sehat',
    }),
    leaveFor(4, 'ANNUAL', addDays(today, 7), addDays(today, 11), 'Liburan keluarga akhir tahun'),
    leaveFor(7, 'PERSONAL', passportDay, passportDay, 'Mengurus perpanjangan paspor', {
      status: 'REJECTED',
      note: 'Bertepatan dengan rilis kampanye; mohon ajukan tanggal lain',
    }),
  ];

  return {
    departments,
    positions,
    schedules,
    employees,
    accounts,
    holidays,
    attendances,
    corrections,
    revisions,
    leave,
  };
}
