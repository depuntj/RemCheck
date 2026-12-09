import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '@remcheck/contracts';
import { correction } from '@/test/fixtures';
import { json, renderScreen, serveSignedIn } from '@/test/harness';
import { ApprovalsPage } from './ApprovalsPage';

const someoneElse = correction({
  id: 'c-other',
  employee: { ...correction().employee, id: 'e7' },
  canDecide: true,
});
const mine = correction({
  id: 'c-mine',
  workDate: '2026-12-07',
  employee: { ...correction().employee, id: 'e1', fullName: 'Sari Wulandari' },
  canDecide: false,
});
const hrDone = correction({
  id: 'c-hr-done',
  workDate: '2026-12-05',
  employee: { ...correction().employee, id: 'e9', fullName: 'Rina Hartono' },
  hrApprovedBy: 'u3',
  hrApprovedAt: '2026-12-08T03:00:00Z',
  awaiting: ['IT'],
  canDecide: true,
});

function serveInbox(role: Role) {
  serveSignedIn(role, (url) =>
    url.includes('/corrections?') ? json(200, [someoneElse, mine, hrDone]) : undefined,
  );
  renderScreen(<ApprovalsPage />);
}

const card = (name: RegExp) => screen.findByRole('article', { name });

describe('ApprovalsPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('offers the HR approval only to HR admins on items awaiting HR', async () => {
    serveInbox('HR_ADMIN');
    const other = await card(/Dimas Saputra/);
    expect(within(other).getByRole('button', { name: 'Setujui (HR)' })).toBeInTheDocument();
    expect(within(other).queryByRole('button', { name: 'Setujui (IT)' })).not.toBeInTheDocument();

    const done = await card(/Rina Hartono/);
    expect(within(done).queryByRole('button', { name: /Setujui/ })).not.toBeInTheDocument();
  });

  it('gives IT admins the IT side', async () => {
    serveInbox('IT_ADMIN');
    const done = await card(/Rina Hartono/);
    expect(within(done).getByRole('button', { name: 'Setujui (IT)' })).toBeInTheDocument();
    expect(within(done).getByRole('button', { name: 'Tolak' })).toBeInTheDocument();
  });

  it('hides actions on the caller’s own records', async () => {
    serveInbox('HR_ADMIN');
    const own = await card(/Sari Wulandari/);
    expect(within(own).queryByRole('button')).not.toBeInTheDocument();
    expect(within(own).getByText('Absensimu sendiri: diputuskan admin lain.')).toBeInTheDocument();
  });
});
