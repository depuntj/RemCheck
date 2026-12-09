import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { correction } from '@/test/fixtures';
import { json, serve } from '@/test/harness';
import { useDecide } from './queries';

describe('useDecide', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('refreshes attendance as well as the inbox, since an approval can apply the change', async () => {
    serve(() => json(200, correction({ status: 'APPROVED' })));
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useDecide(), { wrapper });

    await act(() => result.current.mutateAsync({ id: 'c1' }));

    const keys = invalidate.mock.calls.map((call) => call[0]?.queryKey);
    expect(keys).toEqual(expect.arrayContaining([['corrections'], ['attendance']]));
  });
});
