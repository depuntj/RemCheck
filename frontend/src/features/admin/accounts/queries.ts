import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AccountDto, Page, Role } from '@remcheck/contracts';
import { api, jsonBody } from '@/lib/api';

const accountsKey = ['accounts'] as const;

export function useAccounts(page: number, search: string) {
  const params = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (search) params.set('search', search);
  return useQuery({
    queryKey: [...accountsKey, page, search],
    queryFn: () => api<Page<AccountDto>>(`/accounts?${params}`),
    placeholderData: keepPreviousData,
  });
}

export type AccountAction =
  | { kind: 'role'; userId: string; role: Role }
  | { kind: 'lock' | 'unlock'; userId: string }
  | { kind: 'reset-password'; userId: string; password: string };

export function useAccountAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: AccountAction) => {
      switch (action.kind) {
        case 'role':
          return api(`/accounts/${action.userId}/role`, jsonBody('PATCH', { role: action.role }));
        case 'reset-password':
          return api(
            `/accounts/${action.userId}/reset-password`,
            jsonBody('POST', { password: action.password }),
          );
        default:
          return api(`/accounts/${action.userId}/${action.kind}`, jsonBody('POST'));
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountsKey }),
  });
}
