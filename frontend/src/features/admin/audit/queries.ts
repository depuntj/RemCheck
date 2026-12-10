import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { AuditAction, AuditEntryDto, AuditOutcome, Page } from '@remcheck/contracts';
import { api } from '@/lib/api';

export interface AuditFilters {
  from: string;
  to: string;
  search: string;
  action: AuditAction | '';
  outcome: AuditOutcome | '';
}

export const PAGE_SIZE = 25;

export function useAuditLog(filters: AuditFilters, page: number) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  return useQuery({
    queryKey: ['audit-logs', filters, page],
    queryFn: () => api<Page<AuditEntryDto>>(`/audit-logs?${params}`),
    placeholderData: keepPreviousData,
  });
}
