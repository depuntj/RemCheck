import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EmployeeDto, EmployeeInput, Page, Role } from '@remcheck/contracts';
import { api, jsonBody } from '@/lib/api';

export const employeesKey = ['employees'] as const;

export interface EmployeeFilters {
  page: number;
  search: string;
  departmentId: string;
}

export function useEmployees({ page, search, departmentId }: EmployeeFilters) {
  const params = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (search) params.set('search', search);
  if (departmentId) params.set('departmentId', departmentId);
  return useQuery({
    queryKey: [...employeesKey, page, search, departmentId],
    queryFn: () => api<Page<EmployeeDto>>(`/employees?${params}`),
    placeholderData: keepPreviousData,
  });
}

export type NewEmployee = EmployeeInput & { password: string; role?: Role };

export function useSaveEmployee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: EmployeeInput | NewEmployee }) =>
      api<EmployeeDto>(
        id ? `/employees/${id}` : '/employees',
        jsonBody(id ? 'PATCH' : 'POST', input),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: employeesKey }),
  });
}

export const deleteEmployee = (id: string) => api<void>(`/employees/${id}`, { method: 'DELETE' });
