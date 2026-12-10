import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EmployeeDto, EmployeeMonth, YearlyReport } from '@remcheck/contracts';
import { api, jsonBody } from '@/lib/api';
import { employeesKey } from '../employees/queries';

export function useEmployee(id: string) {
  return useQuery({
    queryKey: [...employeesKey, 'one', id],
    queryFn: () => api<EmployeeDto>(`/employees/${id}`),
  });
}

/** The employee's year, month by month: the yearly report narrowed to one row. */
export function useEmployeeYear(id: string, year: string) {
  return useQuery({
    queryKey: ['attendance', 'yearly', year, 'employee', id],
    queryFn: () =>
      api<YearlyReport>(`/reports/yearly?${new URLSearchParams({ year, employeeId: id })}`),
    select: (report) => report.rows[0] ?? null,
    placeholderData: keepPreviousData,
  });
}

export function useEmployeeMonth(id: string, month: string) {
  return useQuery({
    queryKey: ['attendance', 'employee-month', id, month],
    queryFn: () =>
      api<EmployeeMonth>(
        `/reports/employee-month?${new URLSearchParams({ employeeId: id, month })}`,
      ),
    placeholderData: keepPreviousData,
  });
}

export function useSetLeaveAllowance(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (days: number) =>
      api<EmployeeDto>(`/employees/${id}/leave-allowance`, jsonBody('PATCH', { days })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: employeesKey }),
  });
}
