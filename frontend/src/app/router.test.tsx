import { render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '@remcheck/contracts';
import { App } from './App';
import { routes } from './router';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const userWith = (role: Role, mustChangePassword = false) => ({
  userId: 'u1',
  employeeId: 'e1',
  email: 'someone@remcheck.test',
  fullName: 'Sari Wulandari',
  role,
  mustChangePassword,
});

type Handler = (url: string, init?: RequestInit) => Response | undefined;

function serve(handler: Handler) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      return (
        handler(url, init) ??
        (url.endsWith('/corrections/pending-count') ? json(200, { count: 2 }) : json(200, {}))
      );
    }),
  );
}

const signedInAs = (role: Role, mustChangePassword = false) =>
  serve((url) =>
    url.endsWith('/auth/refresh')
      ? json(200, { accessToken: 't', user: userWith(role, mustChangePassword) })
      : undefined,
  );

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App router={router} />);
  return router;
}

const settlesAt = (router: ReturnType<typeof renderAt>, path: string) =>
  waitFor(() => expect(router.state.location.pathname).toBe(path));

describe('routing', () => {
  beforeEach(() => vi.useRealTimers());
  afterEach(() => vi.unstubAllGlobals());

  it('sends visitors without a session to the sign-in page', async () => {
    serve((url) =>
      url.endsWith('/auth/refresh')
        ? json(401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'x' })
        : undefined,
    );
    const router = renderAt('/absen');
    await settlesAt(router, '/masuk');
  });

  it('keeps employees out of the admin area', async () => {
    signedInAs('EMPLOYEE');
    const router = renderAt('/admin');
    await settlesAt(router, '/absen');
  });

  it('forces a password change before anything else', async () => {
    signedInAs('EMPLOYEE', true);
    const router = renderAt('/riwayat');
    await settlesAt(router, '/ganti-password');
  });

  it('hides accounts from HR admins, in the nav and by route', async () => {
    signedInAs('HR_ADMIN');
    const router = renderAt('/admin/akun');
    await settlesAt(router, '/admin');
    const nav = await screen.findByRole('navigation', { name: 'Menu admin' });
    expect(within(nav).queryByRole('link', { name: /Akun/ })).not.toBeInTheDocument();
  });

  it('shows accounts and the pending corrections badge to IT admins', async () => {
    signedInAs('IT_ADMIN');
    const router = renderAt('/admin/akun');
    await settlesAt(router, '/admin/akun');
    const nav = await screen.findByRole('navigation', { name: 'Menu admin' });
    expect(within(nav).getByRole('link', { name: /Akun/ })).toBeInTheDocument();
    expect(
      await within(nav).findByRole('link', { name: /Persetujuan.*2 menunggu/ }),
    ).toBeInTheDocument();
  });

  it('signs out to the sign-in page when a later refresh fails', async () => {
    let refreshes = 0;
    serve((url) => {
      if (url.endsWith('/auth/refresh')) {
        refreshes += 1;
        return refreshes === 1
          ? json(200, { accessToken: 't', user: userWith('HR_ADMIN') })
          : json(401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'x' });
      }
      if (url.endsWith('/corrections/pending-count')) {
        return json(401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'x' });
      }
      return undefined;
    });
    const router = renderAt('/admin');
    await settlesAt(router, '/masuk');
  });
});
