import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuditEntryDto } from '@remcheck/contracts';
import { json, renderAt, serveSignedIn } from '@/test/harness';

const entry = (overrides: Partial<AuditEntryDto>): AuditEntryDto => ({
  id: crypto.randomUUID(),
  at: '2026-12-10T03:04:05.000Z',
  action: 'employee.update',
  actorName: 'Sari Wulandari',
  actorEmail: 'hr1@remcheck.test',
  actorRole: 'HR_ADMIN',
  targetId: '0f8fad5b-d9cb-469f-a165-70867728950e',
  targetLabel: 'Budi Santoso',
  outcome: 'SUCCESS',
  statusCode: 200,
  errorCode: null,
  reason: null,
  ip: '10.0.0.7',
  ...overrides,
});

const items = [
  entry({}),
  entry({
    action: 'account.lock',
    targetLabel: null,
    outcome: 'REJECTED',
    statusCode: 403,
    errorCode: 'FORBIDDEN',
  }),
  entry({
    action: 'auth.login',
    actorName: null,
    actorEmail: 'tamu@contoh.test',
    actorRole: null,
    targetId: null,
    targetLabel: null,
    outcome: 'REJECTED',
    statusCode: 401,
    errorCode: 'INVALID_CREDENTIALS',
  }),
];

describe('AuditLogPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads each entry as who did what to whom, and how it ended', async () => {
    const asked = vi.fn();
    serveSignedIn('IT_ADMIN', (url) => {
      if (!url.includes('/audit-logs')) return undefined;
      asked(new URL(url, 'http://test').searchParams.toString());
      return json(200, { items, total: 3, page: 1, pageSize: 25 });
    });
    renderAt('/admin/log-audit');

    await screen.findByText('Budi Santoso');
    const rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('10 Des 2026');
    expect(rows[1]).toHaveTextContent('10.04.05 WIB');
    expect(rows[1]).toHaveTextContent('Sari Wulandari');
    expect(rows[1]).toHaveTextContent('Admin HR');
    expect(rows[1]).toHaveTextContent('Mengubah data karyawan');
    expect(rows[1]).toHaveTextContent('Budi Santoso');
    expect(rows[1]).toHaveTextContent('Berhasil');
    expect(rows[2]).toHaveTextContent('Mengunci akun');
    expect(rows[2]).toHaveTextContent('0f8fad5b');
    expect(rows[2]).toHaveTextContent('DitolakTidak punya akses');
    expect(rows[3]).toHaveTextContent('tamu@contoh.test');
    expect(rows[3]).toHaveTextContent('Akun tidak terdaftar');
    expect(rows[3]).toHaveTextContent('Email atau kata sandi salah');

    const filters = screen.getByRole('search', { name: 'Filter log audit' });
    fireEvent.change(within(filters).getByLabelText('Aksi'), {
      target: { value: 'auth.login' },
    });
    fireEvent.change(within(filters).getByLabelText('Hasil'), {
      target: { value: 'REJECTED' },
    });
    await waitFor(() =>
      expect(asked).toHaveBeenLastCalledWith(
        'page=1&pageSize=25&action=auth.login&outcome=REJECTED',
      ),
    );
  });
});
