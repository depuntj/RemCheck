import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { YearlyReport } from '@remcheck/contracts';
import { api } from '@/lib/api';

export function yearlyParams(year: string, departmentId: string) {
  const params = new URLSearchParams({ year });
  if (departmentId) params.set('departmentId', departmentId);
  return params;
}

export function useYearlyReport(year: string, departmentId: string) {
  return useQuery({
    queryKey: ['attendance', 'yearly', year, departmentId],
    queryFn: () => api<YearlyReport>(`/reports/yearly?${yearlyParams(year, departmentId)}`),
    placeholderData: keepPreviousData,
  });
}
