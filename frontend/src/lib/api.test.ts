import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, onSessionLost, refreshSession, setAccessToken } from './api';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const user = {
  userId: 'u1',
  employeeId: 'e1',
  email: 'budi@remcheck.test',
  fullName: 'Budi Santoso',
  role: 'EMPLOYEE',
  mustChangePassword: false,
};

describe('api', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    setAccessToken('old-token');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    onSessionLost(() => {});
  });

  const authHeader = (call: number) =>
    new Headers(fetchMock.mock.calls[call][1]?.headers).get('authorization');

  it('reads a 204 from refresh as nobody signed in', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(refreshSession()).resolves.toBeNull();
  });

  it('waits for a refresh running in another tab before sending its own', async () => {
    let release = () => {};
    const otherTab = new Promise<void>((resolve) => (release = resolve));
    const request = vi.fn(async (_name: string, task: () => Promise<unknown>) => {
      await otherTab;
      return task();
    });
    vi.stubGlobal('navigator', { locks: { request } });
    fetchMock.mockResolvedValue(json(200, { accessToken: 'new-token', user }));

    const pending = refreshSession();
    await Promise.resolve();
    expect(fetchMock).not.toHaveBeenCalled();
    release();
    await expect(pending).resolves.toMatchObject({ accessToken: 'new-token' });
    expect(request).toHaveBeenCalledWith('remcheck-refresh', expect.any(Function));
  });

  it('sends the access token and parses JSON', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await expect(api('/attendance/today')).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/attendance/today');
    expect(authHeader(0)).toBe('Bearer old-token');
  });

  it('refreshes once on 401 and retries the request with the new token', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'x' }))
      .mockResolvedValueOnce(json(200, { accessToken: 'new-token', user }))
      .mockResolvedValueOnce(json(200, { ok: true }));

    await expect(api('/attendance/today')).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/refresh');
    expect(authHeader(2)).toBe('Bearer new-token');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('shares one refresh between concurrent 401s', async () => {
    const unauthorized = () => json(401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'x' });
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) return json(200, { accessToken: 'new-token', user });
      return fetchMock.mock.calls.filter(([u]) => u === url).length <= 1
        ? unauthorized()
        : json(200, { url });
    });

    await Promise.all([api('/a'), api('/b')]);
    const refreshes = fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/auth/refresh'));
    expect(refreshes).toHaveLength(1);
  });

  it('reports a lost session when the refresh fails', async () => {
    const lost = vi.fn();
    onSessionLost(lost);
    fetchMock
      .mockResolvedValueOnce(json(401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'x' }))
      .mockResolvedValueOnce(json(401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'x' }));

    await expect(api('/attendance/today')).rejects.toMatchObject({ status: 401 });
    expect(lost).toHaveBeenCalledOnce();
  });

  it('throws an ApiError carrying the server code', async () => {
    fetchMock.mockResolvedValueOnce(
      json(409, { statusCode: 409, code: 'ALREADY_CHECKED_IN', message: 'Already checked in' }),
    );
    const error = await api('/attendance/check-in', { method: 'POST' }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'ALREADY_CHECKED_IN' });
  });

  it('maps a network failure to SERVICE_UNAVAILABLE', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(api('/attendance/today')).rejects.toMatchObject({
      status: 0,
      code: 'SERVICE_UNAVAILABLE',
    });
  });
});
