import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CorrectionDto, CorrectionStatus } from '@remcheck/contracts';
import { api, jsonBody } from '@/lib/api';

const inboxKey = ['corrections'] as const;

export function useInbox(status: CorrectionStatus) {
  return useQuery({
    queryKey: [...inboxKey, 'inbox', status],
    queryFn: () => api<CorrectionDto[]>(`/corrections?status=${status}`),
    refetchInterval: 60_000,
  });
}

export function useDecide() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      note === undefined
        ? api<CorrectionDto>(`/corrections/${id}/approve`, jsonBody('POST'))
        : api<CorrectionDto>(`/corrections/${id}/reject`, jsonBody('POST', { note })),
    // The pending-count badge shares this prefix, so it updates with the inbox.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKey }),
  });
}
