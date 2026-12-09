import { render } from '@testing-library/react';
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

/** Answers every request with `handler`, falling back to an empty 200. */
export function serve(handler: Handler) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    return (
      (await handler(url, init)) ??
      (url.endsWith('/corrections/pending-count') ? json(200, { count: 2 }) : json(200, {}))
    );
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
