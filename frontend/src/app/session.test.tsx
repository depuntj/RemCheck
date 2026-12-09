import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { record, today } from '@/test/fixtures';
import { json, renderAt, serve, userWith } from '@/test/harness';

describe('switching accounts', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('never shows the previous user’s data to the next one', async () => {
    let signedIn: 'budi' | 'dimas' = 'budi';
    serve((url) => {
      if (url.endsWith('/auth/refresh')) {
        return json(200, { accessToken: 't', user: userWith('EMPLOYEE') });
      }
      if (url.endsWith('/auth/login')) {
        signedIn = 'dimas';
        return json(200, {
          accessToken: 't2',
          user: { ...userWith('EMPLOYEE'), userId: 'u2', employeeId: 'e2', fullName: 'Dimas' },
        });
      }
      if (url.endsWith('/auth/logout')) return new Response(null, { status: 204 });
      if (url.endsWith('/attendance/me/today')) {
        return json(
          200,
          signedIn === 'budi' ? today({ state: 'CHECKED_IN', record: record() }) : today(),
        );
      }
      return undefined;
    });

    renderAt('/absen');
    expect(await screen.findByRole('button', { name: 'Absen pulang' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /Profil/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Keluar/ }));
    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: 'dimas@remcheck.test' },
    });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'Password123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));

    expect(await screen.findByRole('button', { name: 'Absen masuk' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Absen pulang' })).not.toBeInTheDocument();
  });
});
