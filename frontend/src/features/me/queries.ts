import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AttendanceDto,
  CorrectionDto,
  CorrectionRequest,
  TodayView,
} from '@remcheck/contracts';
import { api, jsonBody } from '@/lib/api';
import type { Fix } from '@/components/LocationCapture';

export const meKeys = {
  today: ['me', 'today'] as const,
  history: (from: string, to: string) => ['me', 'history', from, to] as const,
  corrections: ['me', 'corrections'] as const,
};

export function useToday() {
  return useQuery({
    queryKey: meKeys.today,
    queryFn: () => api<TodayView>('/attendance/me/today'),
    refetchInterval: 60_000,
  });
}

export function useHistory(from: string, to: string) {
  return useQuery({
    queryKey: meKeys.history(from, to),
    queryFn: () => api<AttendanceDto[]>(`/attendance/me/history?from=${from}&to=${to}`),
  });
}

export function useMyCorrections() {
  return useQuery({
    queryKey: meKeys.corrections,
    queryFn: () => api<CorrectionDto[]>('/corrections/mine'),
  });
}

export type CheckKind = 'check-in' | 'check-out';

export interface CheckPayload {
  kind: CheckKind;
  photo: Blob;
  location: Fix | null;
}

export function useCheck() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, photo, location }: CheckPayload) => {
      const form = new FormData();
      form.append('photo', photo, 'selfie.jpg');
      if (location) {
        form.append('lat', String(location.lat));
        form.append('lng', String(location.lng));
        form.append('accuracyM', String(location.accuracyM));
      }
      return api<AttendanceDto>(`/attendance/me/${kind}`, { method: 'POST', body: form });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
  });
}

export function useRequestCorrection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: CorrectionRequest) =>
      api<CorrectionDto>('/corrections', jsonBody('POST', request)),
    // The admin inbox, its badge and the attendance views all show correction state.
    onSuccess: () =>
      Promise.all(
        [meKeys.corrections, ['corrections'], ['attendance']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
}
