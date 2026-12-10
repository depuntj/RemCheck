import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MyLeave, Role } from '@remcheck/contracts';
import { leave } from '@/test/fixtures';
import { json, renderScreen, serveSignedIn } from '@/test/harness';
import { formatLeaveRange } from './labels';
import { LeaveInboxPage } from './LeaveInboxPage';
import { MyLeavePage } from './MyLeavePage';

const sentTo = (fetchMock: ReturnType<typeof serveSignedIn>, path: string) =>
  fetchMock.mock.calls.find(([url, init]) => String(url).endsWith(path) && init?.method === 'POST');

describe('formatLeaveRange', () => {
  it('names a single day once and a range with its year at the end', () => {
    expect(formatLeaveRange('2026-12-14', '2026-12-14')).toBe('Sen, 14 Des 2026');
    expect(formatLeaveRange('2026-12-14', '2026-12-16')).toBe('Sen, 14 Des – Rab, 16 Des 2026');
  });
});

describe('MyLeavePage', () => {
  afterEach(() => vi.unstubAllGlobals());

  const mine: MyLeave = {
    balance: { year: 2026, allowance: 12, used: 3, pending: 2, remaining: 7 },
    requests: [
      leave({ id: 'l-wait', days: 2, canCancel: true }),
      leave({
        id: 'l-no',
        status: 'REJECTED',
        startDate: '2026-11-02',
        endDate: '2026-11-02',
        days: 1,
        decidedAt: '2026-10-30T03:00:00Z',
        decisionNote: 'Tutup buku bulanan',
      }),
    ],
  };

  it('shows what is left of the allowance and how each request was decided', async () => {
    serveSignedIn('EMPLOYEE', (url) => (url.endsWith('/leave/mine') ? json(200, mine) : undefined));
    renderScreen(<MyLeavePage />);
    expect(await screen.findByText('7')).toBeInTheDocument();
    expect(screen.getByText(/3 hari terpakai · 2 hari menunggu persetujuan/)).toBeInTheDocument();
    expect(screen.getByText('Menunggu HR')).toBeInTheDocument();
    expect(screen.getByText(/Tutup buku bulanan/)).toBeInTheDocument();
    // Only the waiting request can still be withdrawn.
    expect(screen.getAllByRole('button', { name: 'Batalkan pengajuan' })).toHaveLength(1);
  });

  it('sends a leave request with the chosen type and dates', async () => {
    const fetchMock = serveSignedIn('EMPLOYEE', (url, init) => {
      if (url.endsWith('/leave/mine')) return json(200, mine);
      if (url.endsWith('/leave') && init?.method === 'POST') return json(201, leave());
      return undefined;
    });
    renderScreen(<MyLeavePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ajukan cuti' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ajukan cuti' });
    expect(within(dialog).getByText(/Sisa 7 hari/)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Jenis'), { target: { value: 'SICK' } });
    fireEvent.change(within(dialog).getByLabelText('Mulai'), { target: { value: '2026-12-14' } });
    fireEvent.change(within(dialog).getByLabelText('Selesai'), { target: { value: '2026-12-16' } });
    fireEvent.change(within(dialog).getByLabelText('Alasan'), {
      target: { value: 'Demam, surat dokter menyusul' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kirim pengajuan' }));

    await waitFor(() => expect(sentTo(fetchMock, '/leave')).toBeDefined());
    expect(JSON.parse(String(sentTo(fetchMock, '/leave')![1]!.body))).toEqual({
      type: 'SICK',
      startDate: '2026-12-14',
      endDate: '2026-12-16',
      reason: 'Demam, surat dokter menyusul',
    });
  });

  it('keeps the end date from falling before the start', async () => {
    serveSignedIn('EMPLOYEE', (url) => (url.endsWith('/leave/mine') ? json(200, mine) : undefined));
    renderScreen(<MyLeavePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ajukan cuti' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ajukan cuti' });
    fireEvent.change(within(dialog).getByLabelText('Mulai'), { target: { value: '2026-12-20' } });
    expect(within(dialog).getByLabelText('Selesai')).toHaveValue('2026-12-20');
  });
});

describe('LeaveInboxPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  const someoneElse = leave({
    id: 'l-other',
    employee: { ...leave().employee, id: 'e7' },
    canDecide: true,
  });
  const own = leave({
    id: 'l-own',
    employee: { ...leave().employee, id: 'e1', fullName: 'Sari Wulandari' },
  });

  function serveInbox(role: Role) {
    const fetchMock = serveSignedIn(role, (url, init) => {
      if (url.includes('/leave?')) {
        const forRole = role === 'HR_ADMIN' ? someoneElse : { ...someoneElse, canDecide: false };
        return json(200, [forRole, own]);
      }
      if (init?.method === 'POST') return json(200, { ...someoneElse, status: 'APPROVED' });
      return undefined;
    });
    renderScreen(<LeaveInboxPage />);
    return fetchMock;
  }

  it('lets HR approve someone else’s leave but not their own', async () => {
    const fetchMock = serveInbox('HR_ADMIN');
    const other = await screen.findByRole('article', { name: /Dimas Saputra/ });
    const mine = screen.getByRole('article', { name: /Sari Wulandari/ });
    expect(within(mine).queryByRole('button', { name: 'Setujui' })).not.toBeInTheDocument();
    expect(within(mine).getByText(/diputuskan HR lain/)).toBeInTheDocument();

    fireEvent.click(within(other).getByRole('button', { name: 'Setujui' }));
    await waitFor(() => expect(sentTo(fetchMock, '/leave/l-other/approve')).toBeDefined());
  });

  it('shows IT admins the requests without a say in them', async () => {
    serveInbox('IT_ADMIN');
    // The server sends canDecide false to IT; the screen explains why.
    const other = await screen.findByRole('article', { name: /Dimas Saputra/ });
    expect(within(other).getByText('Hanya HR yang memutuskan cuti.')).toBeInTheDocument();
  });

  it('asks HR for a reason before rejecting', async () => {
    const fetchMock = serveInbox('HR_ADMIN');
    const other = await screen.findByRole('article', { name: /Dimas Saputra/ });
    fireEvent.click(within(other).getByRole('button', { name: 'Tolak' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tolak cuti' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tolak cuti' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/minimal 3 karakter/);

    fireEvent.change(within(dialog).getByLabelText('Alasan penolakan'), {
      target: { value: 'Tutup buku akhir tahun' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tolak cuti' }));
    await waitFor(() => expect(sentTo(fetchMock, '/leave/l-other/reject')).toBeDefined());
    expect(JSON.parse(String(sentTo(fetchMock, '/leave/l-other/reject')![1]!.body))).toEqual({
      note: 'Tutup buku akhir tahun',
    });
  });
});
