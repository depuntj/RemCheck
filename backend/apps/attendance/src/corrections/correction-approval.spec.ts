import { describe, expect, it } from 'vitest';
import type { RpcException } from '@nestjs/microservices';
import {
  approve,
  initialState,
  reject,
  revalidate,
  type Approver,
  type ApprovalState,
} from './correction-approval.js';

const owner = 'emp-owner';
const hr1: Approver = { userId: 'u-hr1', employeeId: 'emp-hr1', role: 'HR_ADMIN' };
const hr2: Approver = { userId: 'u-hr2', employeeId: 'emp-hr2', role: 'HR_ADMIN' };
const it1: Approver = { userId: 'u-it1', employeeId: 'emp-it1', role: 'IT_ADMIN' };
const staff: Approver = { userId: 'u-staff', employeeId: owner, role: 'EMPLOYEE' };

const pending = (overrides: Partial<ApprovalState> = {}): ApprovalState => ({
  status: 'PENDING',
  ownerEmployeeId: owner,
  hrApprovedBy: null,
  itApprovedBy: null,
  ...overrides,
});

function errorCode(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (err) {
    return ((err as RpcException).getError() as { code: string }).code;
  }
  return undefined;
}

describe('approve', () => {
  it('completes after one HR and one IT approval, in either order', () => {
    expect(approve(approve(pending(), hr1), it1).status).toBe('APPROVED');
    expect(approve(approve(pending(), it1), hr1).status).toBe('APPROVED');
  });

  it('stays pending after a single side', () => {
    const state = approve(pending(), hr1);
    expect(state.status).toBe('PENDING');
    expect(state.hrApprovedBy).toBe('u-hr1');
  });

  it('refuses employees', () => {
    expect(errorCode(() => approve(pending(), { ...staff, employeeId: 'someone' }))).toBe(
      'CORRECTION_NOT_ALLOWED',
    );
  });

  it('refuses the owner of the record, even an admin', () => {
    const state = pending({ ownerEmployeeId: hr1.employeeId });
    expect(errorCode(() => approve(state, hr1))).toBe('SELF_APPROVAL');
  });

  it('refuses a second approval on a side already approved', () => {
    expect(errorCode(() => approve(pending({ hrApprovedBy: 'u-hr1' }), hr2))).toBe(
      'SIDE_ALREADY_APPROVED',
    );
  });

  it('never lets an IT admin fill the HR side', () => {
    expect(errorCode(() => approve(pending({ itApprovedBy: 'u-it1' }), it1))).toBe(
      'SIDE_ALREADY_APPROVED',
    );
  });

  it('refuses one person on both sides after a role change', () => {
    const promoted: Approver = { ...hr1, role: 'IT_ADMIN' };
    expect(errorCode(() => approve(pending({ hrApprovedBy: 'u-hr1' }), promoted))).toBe(
      'SAME_PERSON_BOTH_SIDES',
    );
  });

  it('refuses anything that is no longer pending', () => {
    expect(errorCode(() => approve(pending({ status: 'REJECTED' }), hr1))).toBe('NOT_PENDING');
  });
});

describe('initialState', () => {
  it('counts an admin opening a correction on someone else as their side', () => {
    expect(initialState(owner, hr1).hrApprovedBy).toBe('u-hr1');
    expect(initialState(owner, it1).itApprovedBy).toBe('u-it1');
  });

  it('pre-approves nothing when the owner requests it', () => {
    const state = initialState(owner, staff);
    expect(state.hrApprovedBy).toBeNull();
    expect(state.itApprovedBy).toBeNull();
    const own = initialState(hr1.employeeId, hr1);
    expect(own.hrApprovedBy).toBeNull();
  });
});

describe('reject', () => {
  it('rejects a pending correction', () => {
    expect(reject(pending(), it1).status).toBe('REJECTED');
  });

  it('refuses the owner and employees', () => {
    expect(errorCode(() => reject(pending({ ownerEmployeeId: it1.employeeId }), it1))).toBe(
      'SELF_APPROVAL',
    );
    expect(errorCode(() => reject(pending(), { ...staff, employeeId: 'x' }))).toBe(
      'CORRECTION_NOT_ALLOWED',
    );
  });
});

describe('revalidate', () => {
  it('voids a side whose approver no longer holds the role', () => {
    const state = pending({ hrApprovedBy: 'u-hr1', itApprovedBy: 'u-it1', status: 'APPROVED' });
    const next = revalidate(state, { 'u-hr1': 'IT_ADMIN', 'u-it1': 'IT_ADMIN' });
    expect(next.hrApprovedBy).toBeNull();
    expect(next.itApprovedBy).toBe('u-it1');
    expect(next.status).toBe('PENDING');
  });

  it('keeps a valid approval as is', () => {
    const state = pending({ hrApprovedBy: 'u-hr1', itApprovedBy: 'u-it1', status: 'APPROVED' });
    expect(revalidate(state, { 'u-hr1': 'HR_ADMIN', 'u-it1': 'IT_ADMIN' }).status).toBe('APPROVED');
  });
});
