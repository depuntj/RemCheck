import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  DepartmentDto,
  DepartmentInput,
  HolidayDto,
  HolidayInput,
  PositionDto,
  PositionInput,
  WorkScheduleDto,
  WorkScheduleInput,
} from '@remcheck/contracts';
import { api, jsonBody } from '@/lib/api';

/** The master-data resources, by API path; each one is a flat list with create, update, delete. */
export interface Resources {
  departments: { dto: DepartmentDto; input: DepartmentInput };
  positions: { dto: PositionDto; input: PositionInput };
  'work-schedules': { dto: WorkScheduleDto; input: WorkScheduleInput };
  holidays: { dto: HolidayDto; input: HolidayInput };
}

export type Resource = keyof Resources;

export const masterKey = (resource: Resource) => ['master', resource] as const;

export function useMasterList<R extends Exclude<Resource, 'holidays'>>(resource: R) {
  return useQuery({
    queryKey: masterKey(resource),
    queryFn: () => api<Resources[R]['dto'][]>(`/${resource}`),
    staleTime: 60_000,
  });
}

export function useHolidays(year: number) {
  return useQuery({
    queryKey: [...masterKey('holidays'), year],
    queryFn: () => api<HolidayDto[]>(`/holidays?year=${year}`),
  });
}

export function useSaveMaster<R extends Resource>(resource: R) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: Resources[R]['input'] }) =>
      api<Resources[R]['dto']>(
        id ? `/${resource}/${id}` : `/${resource}`,
        jsonBody(id ? 'PATCH' : 'POST', input),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: masterKey(resource) }),
  });
}

export const deleteMaster = (resource: Resource, id: string) =>
  api<void>(`/${resource}/${id}`, { method: 'DELETE' });
