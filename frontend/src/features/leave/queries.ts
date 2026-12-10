import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LeaveDto, LeaveRequestInput, LeaveStatus, MyLeave } from '@remcheck/contracts';
import { api, jsonBody } from '@/lib/api';

export const leaveKeys = {
  all: ['leave'] as const,
  mine: ['leave', 'mine'] as const,
  inbox: (status: LeaveStatus) => ['leave', 'inbox', status] as const,
  pendingCount: ['leave', 'pending-count'] as const,
};

export function useMyLeave() {
  return useQuery({
    queryKey: leaveKeys.mine,
    queryFn: () => api<MyLeave>('/leave/mine'),
  });
}

export function useLeaveInbox(status: LeaveStatus) {
  return useQuery({
    queryKey: leaveKeys.inbox(status),
    queryFn: () => api<LeaveDto[]>(`/leave?status=${status}`),
    refetchInterval: 60_000,
  });
}

export function usePendingLeave(enabled: boolean) {
  return useQuery({
    queryKey: leaveKeys.pendingCount,
    queryFn: () => api<{ count: number }>('/leave/pending-count'),
    refetchInterval: 60_000,
    select: (data) => data.count,
    enabled,
  });
}

/** Leave decides whether today allows check-in and who the dashboard counts as missing. */
function useRefreshLeave() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [leaveKeys.all, ['me', 'today'], ['attendance']].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
}

export function useRequestLeave() {
  const refresh = useRefreshLeave();
  return useMutation({
    mutationFn: (input: LeaveRequestInput) => api<LeaveDto>('/leave', jsonBody('POST', input)),
    onSuccess: refresh,
  });
}

export function useCancelLeave() {
  const refresh = useRefreshLeave();
  return useMutation({
    mutationFn: (id: string) => api<LeaveDto>(`/leave/${id}/cancel`, jsonBody('POST')),
    onSuccess: refresh,
  });
}

export function useDecideLeave() {
  const refresh = useRefreshLeave();
  return useMutation({
    mutationFn: ({
      id,
      decision,
      note,
    }: {
      id: string;
      decision: 'approve' | 'reject';
      note?: string;
    }) => api<LeaveDto>(`/leave/${id}/${decision}`, jsonBody('POST', note ? { note } : {})),
    onSuccess: refresh,
  });
}
