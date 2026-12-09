import { describe, expect, it, vi } from 'vitest';
import { appError, P, type Actor } from '@remcheck/contracts';
import type { RpcClient } from '../rpc/rpc-client.js';
import { OnboardingService } from './onboarding.service.js';

const hr: Actor = { userId: 'u1', employeeId: 'e1', role: 'HR_ADMIN' };

describe('OnboardingService.remove', () => {
  it('locks the login before hiding the employee, so a failed lock leaves HR able to retry', async () => {
    const sent: string[] = [];
    const rpc = {
      send: vi.fn(async (_service: string, pattern: string) => {
        sent.push(pattern);
        if (pattern === P.AUTH_LOCK_BY_EMPLOYEE) {
          throw appError('SERVICE_UNAVAILABLE', 503, 'auth is restarting');
        }
        return { ok: true };
      }),
    } as unknown as RpcClient;

    await expect(new OnboardingService(rpc).remove(hr, 'e7')).rejects.toBeDefined();
    expect(sent).toEqual([P.AUTH_LOCK_BY_EMPLOYEE]);
  });
});
