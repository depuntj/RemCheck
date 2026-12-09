import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { correction } from '@/test/fixtures';
import { ApprovalTimeline } from './ApprovalTimeline';

const steps = () =>
  within(screen.getByRole('list', { name: 'Alur persetujuan' })).getAllByRole('listitem');

describe('ApprovalTimeline', () => {
  it('shows the request, the approved side and the side still waiting', () => {
    render(
      <ApprovalTimeline
        correction={correction({
          hrApprovedBy: 'u3',
          hrApprovedAt: '2026-12-09T03:00:00Z',
          awaiting: ['IT'],
        })}
      />,
    );
    const [requested, hr, it, outcome] = steps();
    expect(requested).toHaveTextContent('Diajukan oleh Dimas Saputra');
    expect(hr).toHaveTextContent('Disetujui HR');
    expect(hr).toHaveTextContent('10.00');
    expect(it).toHaveTextContent('Menunggu persetujuan IT');
    expect(outcome).toHaveTextContent('Belum diterapkan');
  });

  it('ends at the applied change', () => {
    render(
      <ApprovalTimeline
        correction={correction({
          status: 'APPROVED',
          hrApprovedBy: 'u3',
          hrApprovedAt: '2026-12-09T03:00:00Z',
          itApprovedBy: 'u1',
          itApprovedAt: '2026-12-09T04:00:00Z',
          appliedAt: '2026-12-09T04:00:00Z',
          awaiting: [],
        })}
      />,
    );
    expect(steps()[3]).toHaveTextContent('Diterapkan');
  });

  it('shows a rejection with its note', () => {
    render(
      <ApprovalTimeline
        correction={correction({
          status: 'REJECTED',
          rejectedBy: 'u3',
          rejectedAt: '2026-12-09T03:00:00Z',
          rejectionNote: 'Tidak ada bukti',
          awaiting: [],
        })}
      />,
    );
    expect(steps()[3]).toHaveTextContent('Ditolak');
    expect(steps()[3]).toHaveTextContent('Tidak ada bukti');
  });
});
