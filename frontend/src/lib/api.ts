import type { ErrorBody, SessionUser } from '@remcheck/contracts';
import { messageFor } from './errors';

export interface SessionPayload {
  accessToken: string;
  user: SessionUser;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Indonesian copy for this error, for showing to the person who hit it. */
  get userMessage(): string {
    return messageFor(this.code);
  }
}

let accessToken: string | null = null;
let sessionLost: () => void = () => {};
let refreshing: Promise<SessionPayload | null> | null = null;
const refreshListeners = new Set<(session: SessionPayload) => void>();

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function onSessionLost(handler: () => void): void {
  sessionLost = handler;
}

/** Runs after every successful refresh, so the session's user stays current. */
export function onSessionRefreshed(listener: (session: SessionPayload) => void): () => void {
  refreshListeners.add(listener);
  return () => refreshListeners.delete(listener);
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as Partial<ErrorBody> | null;
  return new ApiError(
    response.status,
    body?.code ?? (response.status >= 500 ? 'INTERNAL' : 'VALIDATION'),
    body?.message ?? response.statusText,
    body?.details,
  );
}

async function send(path: string, init: RequestInit, token: string | null): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set('authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  try {
    return await fetch(`/api${path}`, { ...init, headers, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'SERVICE_UNAVAILABLE', 'Network request failed');
  }
}

/**
 * Tabs share the refresh cookie, and replaying a rotated token ends every session, so a tab
 * sends its refresh only after any other tab's has landed and updated the cookie.
 */
function acrossTabs<T>(task: () => Promise<T>): Promise<T> {
  // Web Locks exist only in secure contexts; over plain http each tab refreshes on its own.
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request('remcheck-refresh', task) : task();
}

/**
 * Trades the httpOnly refresh cookie for a new access token. Concurrent callers share one
 * request, because the server rotates the refresh token and a second use would be rejected.
 */
export function refreshSession(): Promise<SessionPayload | null> {
  refreshing ??= (async () => {
    try {
      const session = await acrossTabs(async () => {
        const response = await send('/auth/refresh', { method: 'POST' }, null);
        // 204: there is no session cookie, so nobody is signed in.
        if (!response.ok || response.status === 204) return null;
        return (await response.json()) as SessionPayload;
      });
      if (!session) return null;
      accessToken = session.accessToken;
      refreshListeners.forEach((listener) => listener(session));
      return session;
    } catch {
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function parse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const type = response.headers.get('content-type') ?? '';
  return (type.includes('application/json') ? response.json() : response.blob()) as Promise<T>;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response = await send(path, init, accessToken);
  if (response.status === 401 && !path.startsWith('/auth/')) {
    const session = await refreshSession();
    if (!session) {
      accessToken = null;
      sessionLost();
      throw await toApiError(response);
    }
    response = await send(path, init, session.accessToken);
  }
  if (!response.ok) throw await toApiError(response);
  return parse<T>(response);
}

export const jsonBody = (method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: unknown) => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});
