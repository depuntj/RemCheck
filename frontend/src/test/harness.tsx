import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createMemoryRouter } from 'react-router';
import { vi } from 'vitest';
import type { Role } from '@remcheck/contracts';
import { App } from '@/app/App';
import { routes } from '@/app/router';

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export const unauthorized = () =>
  json(401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'Please sign in' });

export const userWith = (role: Role, mustChangePassword = false) => ({
  userId: 'u1',
  employeeId: 'e1',
  email: 'someone@remcheck.test',
  fullName: 'Sari Wulandari',
  role,
  mustChangePassword,
});

export type Handler = (url: string, init?: RequestInit) => Response | Promise<Response> | undefined;

const emptyPage = { items: [], total: 0, page: 1, pageSize: 20 };

/** What an untouched API answers, so screens a test does not care about still render. */
function fallback(url: string): Response {
  const path = new URL(url, 'http://test').pathname.replace(/^\/api/, '');
  if (path === '/corrections/pending-count') return json(200, { count: 2 });
  if (path === '/leave/pending-count') return json(200, { count: 0 });
  if (path === '/leave/mine') {
    return json(200, {
      balance: { year: 2026, allowance: 12, used: 0, pending: 0, remaining: 12 },
      requests: [],
    });
  }
  if (path === '/attendance/dashboard') {
    return json(200, {
      date: '2026-12-09',
      dayType: 'WORKDAY',
      activeEmployees: 0,
      present: 0,
      late: 0,
      notCheckedIn: [],
      onLeave: [],
      overtimePending: 0,
      correctionsPending: 0,
      leavePending: 0,
    });
  }
  if (['/accounts', '/employees', '/attendance', '/overtime'].includes(path)) {
    return json(200, emptyPage);
  }
  if (
    [
      '/departments',
      '/positions',
      '/work-schedules',
      '/holidays',
      '/corrections',
      '/leave',
    ].includes(path)
  ) {
    return json(200, []);
  }
  return json(200, {});
}

/** Answers every request with `handler`, falling back to empty API responses. */
export function serve(handler: Handler) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    return (await handler(url, init)) ?? fallback(url);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Signs in as `role` through the refresh cookie, then defers to `handler`. */
export function serveSignedIn(role: Role, handler: Handler = () => undefined, mustChange = false) {
  return serve((url, init) =>
    url.endsWith('/auth/refresh')
      ? json(200, { accessToken: 't', user: userWith(role, mustChange) })
      : handler(url, init),
  );
}

export function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App router={router} />);
  return router;
}

/** Renders one screen inside the app's providers, without the route guards. */
export function renderScreen(ui: ReactElement, path = '/') {
  const router = createMemoryRouter([{ path: '*', element: ui }], { initialEntries: [path] });
  render(<App router={router} />);
  return router;
}
