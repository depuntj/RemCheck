import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { correction, record } from '@/test/fixtures';
import { json, renderAt, serveSignedIn } from '@/test/harness';

const someone = {
  id: 'e7',
  employeeNumber: 'DX-0007',
  fullName: 'Dimas Saputra',
  departmentId: 'd1',
  departmentName: 'Marketing',
  positionName: 'Marketing Specialist',
  isDeleted: false,
};

function serveDetail(employee = someone, onCorrection?: (body: unknown) => void) {
  serveSignedIn('HR_ADMIN', (url, init) => {
    if (url.endsWith('/attendance/a1')) {
      return json(200, { ...record({ workDate: '2026-12-08' }), employee, revisions: [] });
    }
    if (url.endsWith('/corrections') && init?.method === 'POST') {
      onCorrection?.(JSON.parse(String(init.body)));
      return json(201, correction({ awaiting: ['IT'] }));
    }
    if (url.includes('/photos/')) return new Response(new Blob(['x'], { type: 'image/png' }));
    return undefined;
  });
  renderAt('/admin/absensi/a1');
}

describe('AttendanceDetailPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T05:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('lets an admin open a correction on someone else’s record', async () => {
    let sent: unknown;
    serveDetail(someone, (body) => (sent = body));

    fireEvent.click(await screen.findByRole('button', { name: 'Buka koreksi' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Jam masuk'), { target: { value: '08:00' } });
    fireEvent.change(within(dialog).getByLabelText('Alasan'), {
      target: { value: 'Jam masuk tercatat terlambat karena gangguan jaringan.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kirim pengajuan' }));

    await waitFor(() =>
      expect(sent).toMatchObject({
        attendanceId: 'a1',
        proposedCheckInAt: '2026-12-08T01:00:00.000Z',
      }),
    );
  });

  it('does not offer it on the admin’s own record', async () => {
    serveDetail({ ...someone, id: 'e1', fullName: 'Sari Wulandari' });
    expect(await screen.findByRole('heading', { name: 'Sari Wulandari' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Buka koreksi' })).not.toBeInTheDocument();
  });
});
