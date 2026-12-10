import type { EmployeeSummary } from './employee.js';

export const LEAVE_TYPES = ['ANNUAL', 'SICK', 'PERSONAL'] as const;

export type LeaveType = (typeof LEAVE_TYPES)[number];

/** CANCELLED is the requester withdrawing; REJECTED is HR saying no. */
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

/** Annual leave per calendar year, counted in working days. */
/** The allowance a new employee starts with; HR can change it per employee. */
export const ANNUAL_LEAVE_DAYS = 12;
export const MAX_ANNUAL_LEAVE_DAYS = 60;

/** Dates are `YYYY-MM-DD` in WIB; both ends are included. */
export interface LeaveRequestInput {
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
}

export interface LeaveDto {
  id: string;
  employee: EmployeeSummary;
  type: LeaveType;
  startDate: string;
  endDate: string;
  /** Working days in the range: weekends and holidays are not taken from the allowance. */
  days: number;
  reason: string;
  status: LeaveStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  /** Whether the caller can approve or reject it now. */
  canDecide: boolean;
  /** Whether the caller can withdraw it now. */
  canCancel: boolean;
}

export interface LeaveBalance {
  year: number;
  allowance: number;
  /** Approved annual leave this year. */
  used: number;
  /** Annual leave still awaiting HR; held back from what can be requested. */
  pending: number;
  remaining: number;
}

export interface MyLeave {
  balance: LeaveBalance;
  requests: LeaveDto[];
}

export interface LeaveListQuery {
  status?: LeaveStatus;
}

export interface LeaveDecision {
  id: string;
  note?: string;
}

/** An approved leave covering a given day. */
export interface LeaveOnDay {
  id: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
}
