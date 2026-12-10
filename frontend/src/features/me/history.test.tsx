import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { correction, record } from '@/test/fixtures';
import { json, renderAt, serveSignedIn } from '@/test/harness';

const recent = record({
  id: 'a-recent',
  workDate: '2026-12-08',
  checkIn: { at: '2026-12-08T01:40:00Z', photoUrl: '', lat: null, lng: null, accuracyM: null },
  checkOut: null,
  status: {
    late: true,
    shortHours: false,
    missingCheckout: true,
    overtime: null,
    corrected: false,
  },
});
const pending = record({ id: 'a-pending', workDate: '2026-12-07' });

function serveHistory(onCorrection?: (body: unknown) => Response) {
  return serveSignedIn('EMPLOYEE', (url, init) => {
    if (url.includes('/attendance/me/history')) return json(200, [recent, pending]);
    if (url.endsWith('/corrections/mine')) {
      return json(200, [correction({ attendanceId: 'a-pending', workDate: '2026-12-07' })]);
    }
    if (url.endsWith('/corrections') && init?.method === 'POST') {
      return onCorrection?.(JSON.parse(String(init.body)));
    }
    return undefined;
  });
}

describe('history', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T05:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('sums up the month beside the list', async () => {
    serveHistory();
    renderAt('/riwayat');
    const summary = await screen.findByRole('region', { name: 'Ringkasan Desember 2026' });
    await waitFor(() =>
      expect(within(summary).getByText('Hadir').nextSibling).toHaveTextContent('2 hari'),
    );
    expect(within(summary).getByText('Terlambat').nextSibling).toHaveTextContent('1 hari');
    expect(within(summary).getByText('Belum absen pulang').nextSibling).toHaveTextContent('1 hari');
  });

  it('lists the month with statuses and asks for the current month', async () => {
    const fetchMock = serveHistory();
    renderAt('/riwayat');

    expect(await screen.findByRole('heading', { name: 'Desember 2026' })).toBeInTheDocument();
    const day = await screen.findByRole('listitem', { name: /Selasa, 8 Desember 2026/ });
    expect(within(day).getByText('Terlambat')).toBeInTheDocument();
    expect(within(day).getByText('Tidak checkout')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([url]) =>
        String(url).endsWith('/attendance/me/history?from=2026-12-01&to=2026-12-31'),
      ),
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Bulan berikutnya' })).toBeDisabled();
  });

  it('shows a waiting correction instead of offering another', async () => {
    serveHistory();
    renderAt('/riwayat');
    const day = await screen.findByRole('listitem', { name: /Senin, 7 Desember 2026/ });
    expect(await within(day).findByText('Koreksi menunggu')).toBeInTheDocument();
    expect(within(day).queryByRole('button', { name: /Ajukan koreksi/ })).not.toBeInTheDocument();
  });

  it('sends only the changed times as WIB instants with the reason', async () => {
    let sent: unknown = null;
    serveHistory((body) => {
      sent = body;
      return json(201, correction({ attendanceId: 'a-recent' }));
    });
    renderAt('/riwayat');

    const day = await screen.findByRole('listitem', { name: /Selasa, 8 Desember 2026/ });
    fireEvent.click(await within(day).findByRole('button', { name: /Ajukan koreksi/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Jam pulang'), { target: { value: '17:30' } });
    fireEvent.change(within(dialog).getByLabelText('Alasan'), {
      target: { value: 'Lupa absen pulang karena rapat sampai sore.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kirim pengajuan' }));

    await waitFor(() =>
      expect(sent).toEqual({
        attendanceId: 'a-recent',
        reason: 'Lupa absen pulang karena rapat sampai sore.',
        proposedCheckOutAt: '2026-12-08T10:30:00.000Z',
      }),
    );
  });

  it('refuses a request that changes nothing', async () => {
    const onCorrection = vi.fn();
    serveHistory(onCorrection);
    renderAt('/riwayat');

    const day = await screen.findByRole('listitem', { name: /Selasa, 8 Desember 2026/ });
    fireEvent.click(await within(day).findByRole('button', { name: /Ajukan koreksi/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Alasan'), {
      target: { value: 'Jamnya salah tercatat.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kirim pengajuan' }));

    expect(await within(dialog).findByText('Ubah jam masuk atau jam pulang.')).toBeInTheDocument();
    expect(onCorrection).not.toHaveBeenCalled();
  });
});
