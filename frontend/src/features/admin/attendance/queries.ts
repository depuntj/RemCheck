import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AttendanceDetail,
  AttendanceFilter,
  AttendanceRow,
  Dashboard,
  OvertimeDecision,
  OvertimeStatus,
  Page,
} from '@remcheck/contracts';
import { api, jsonBody } from '@/lib/api';

export interface AttendanceFilters {
  from: string;
  to: string;
  departmentId: string;
  status: AttendanceFilter | '';
}

export function filterParams({ from, to, departmentId, status }: AttendanceFilters) {
  const params = new URLSearchParams({ from, to });
  if (departmentId) params.set('departmentId', departmentId);
  if (status) params.set('status', status);
  return params;
}

export function useDashboard(date: string) {
  return useQuery({
    queryKey: ['attendance', 'dashboard', date],
    queryFn: () => api<Dashboard>(`/attendance/dashboard?date=${date}`),
    refetchInterval: 60_000,
  });
}

export function useAttendanceList(filters: AttendanceFilters, page: number) {
  const params = filterParams(filters);
  params.set('page', String(page));
  params.set('pageSize', '20');
  return useQuery({
    queryKey: ['attendance', 'list', filters, page],
    queryFn: () => api<Page<AttendanceRow>>(`/attendance?${params}`),
    placeholderData: keepPreviousData,
  });
}

export function useAttendanceDetail(id: string) {
  return useQuery({
    queryKey: ['attendance', 'detail', id],
    queryFn: () => api<AttendanceDetail>(`/attendance/${id}`),
  });
}

export function useOvertime(status: OvertimeStatus, page: number) {
  return useQuery({
    queryKey: ['attendance', 'overtime', status, page],
    queryFn: () => api<Page<AttendanceRow>>(`/overtime?status=${status}&page=${page}&pageSize=20`),
    placeholderData: keepPreviousData,
  });
}

export function useReviewOvertime() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      attendanceId,
      decision,
      note,
    }: {
      attendanceId: string;
      decision: OvertimeDecision;
      note?: string;
    }) =>
      api<AttendanceRow>(`/overtime/${attendanceId}/review`, jsonBody('POST', { decision, note })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['attendance'] }),
  });
}
