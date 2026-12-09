import { appError, type Role } from '@remcheck/contracts';

export type CorrectionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Approver {
  userId: string;
  employeeId: string;
  role: Role;
}

export interface ApprovalState {
  status: CorrectionStatus;
  ownerEmployeeId: string;
  hrApprovedBy: string | null;
  itApprovedBy: string | null;
}

type Side = 'hrApprovedBy' | 'itApprovedBy';

function sideOf(role: Role): Side | null {
  if (role === 'HR_ADMIN') return 'hrApprovedBy';
  if (role === 'IT_ADMIN') return 'itApprovedBy';
  return null;
}

function otherSide(side: Side): Side {
  return side === 'hrApprovedBy' ? 'itApprovedBy' : 'hrApprovedBy';
}

function withStatus(state: ApprovalState): ApprovalState {
  const complete = state.hrApprovedBy !== null && state.itApprovedBy !== null;
  return { ...state, status: complete ? 'APPROVED' : 'PENDING' };
}

function assertCanDecide(state: ApprovalState, by: Approver): Side {
  if (state.status !== 'PENDING') {
    throw appError('NOT_PENDING', 409, 'This correction has already been decided');
  }
  const side = sideOf(by.role);
  if (side === null) {
    throw appError('CORRECTION_NOT_ALLOWED', 403, 'Only HR and IT admins can decide corrections');
  }
  if (by.employeeId === state.ownerEmployeeId) {
    throw appError('SELF_APPROVAL', 403, 'You cannot decide a correction on your own attendance');
  }
  return side;
}

export function initialState(ownerEmployeeId: string, opener: Approver): ApprovalState {
  const state: ApprovalState = {
    status: 'PENDING',
    ownerEmployeeId,
    hrApprovedBy: null,
    itApprovedBy: null,
  };
  const side = sideOf(opener.role);
  if (side === null || opener.employeeId === ownerEmployeeId) return state;
  return { ...state, [side]: opener.userId };
}

export function approve(state: ApprovalState, by: Approver): ApprovalState {
  const side = assertCanDecide(state, by);
  if (state[side] !== null) {
    throw appError('SIDE_ALREADY_APPROVED', 409, 'Your side has already approved this correction');
  }
  if (state[otherSide(side)] === by.userId) {
    throw appError(
      'SAME_PERSON_BOTH_SIDES',
      409,
      'The same person cannot approve both sides of a correction',
    );
  }
  return withStatus({ ...state, [side]: by.userId });
}

export function reject(state: ApprovalState, by: Approver): ApprovalState {
  assertCanDecide(state, by);
  return { ...state, status: 'REJECTED' };
}

export function revalidate(
  state: ApprovalState,
  currentRoles: Record<string, Role>,
): ApprovalState {
  const keep = (userId: string | null, role: Role) =>
    userId !== null && currentRoles[userId] === role ? userId : null;
  return withStatus({
    ...state,
    hrApprovedBy: keep(state.hrApprovedBy, 'HR_ADMIN'),
    itApprovedBy: keep(state.itApprovedBy, 'IT_ADMIN'),
  });
}
