import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json, renderAt, serve, serveSignedIn, unauthorized, userWith } from '@/test/harness';

const settlesAt = (router: ReturnType<typeof renderAt>, path: string) =>
  waitFor(() => expect(router.state.location.pathname).toBe(path));

describe('routing', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends visitors without a session to the sign-in page', async () => {
    serve((url) => (url.endsWith('/auth/refresh') ? unauthorized() : undefined));
    const router = renderAt('/absen');
    await settlesAt(router, '/masuk');
  });

  it('keeps employees out of the admin area', async () => {
    serveSignedIn('EMPLOYEE');
    const router = renderAt('/admin');
    await settlesAt(router, '/absen');
  });

  it('forces a password change before anything else', async () => {
    serveSignedIn('EMPLOYEE', undefined, true);
    const router = renderAt('/riwayat');
    await settlesAt(router, '/ganti-password');
  });

  it('hides accounts from HR admins, in the nav and by route', async () => {
    serveSignedIn('HR_ADMIN');
    const router = renderAt('/admin/akun');
    await settlesAt(router, '/admin');
    const nav = await screen.findByRole('navigation', { name: 'Menu admin' });
    expect(within(nav).queryByRole('link', { name: /Akun/ })).not.toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Karyawan' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Data karyawan' })).toBeInTheDocument();
  });

  it('keeps the audit log from HR admins, in the nav and by route', async () => {
    serveSignedIn('HR_ADMIN');
    const router = renderAt('/admin/log-audit');
    await settlesAt(router, '/admin');
    const nav = await screen.findByRole('navigation', { name: 'Menu admin' });
    expect(within(nav).queryByRole('link', { name: 'Log audit' })).not.toBeInTheDocument();
  });

  it('opens the audit log for IT admins', async () => {
    serveSignedIn('IT_ADMIN');
    const router = renderAt('/admin/log-audit');
    await settlesAt(router, '/admin/log-audit');
    const nav = await screen.findByRole('navigation', { name: 'Menu admin' });
    expect(within(nav).getByRole('link', { name: 'Log audit' })).toBeInTheDocument();
  });

  it('shows accounts and the pending corrections badge to IT admins', async () => {
    serveSignedIn('IT_ADMIN');
    const router = renderAt('/admin/akun');
    await settlesAt(router, '/admin/akun');
    const nav = await screen.findByRole('navigation', { name: 'Menu admin' });
    expect(within(nav).getByRole('link', { name: /Akun/ })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Karyawan' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Data karyawan' })).toBeInTheDocument();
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
          : unauthorized();
      }
      if (url.endsWith('/corrections/pending-count')) return unauthorized();
      return undefined;
    });
    const router = renderAt('/admin');
    await settlesAt(router, '/masuk');
  });
});
