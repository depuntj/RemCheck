import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { status } from '@/test/fixtures';
import { StatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it('shows every active flag together', () => {
    render(<StatusBadge status={status({ late: true, corrected: true })} />);
    expect(screen.getByText('Terlambat')).toBeInTheDocument();
    expect(screen.getByText('Dikoreksi')).toBeInTheDocument();
    expect(screen.queryByText('Tepat waktu')).not.toBeInTheDocument();
  });

  it('calls a clean workday on time', () => {
    render(<StatusBadge status={status()} />);
    expect(screen.getByText('Tepat waktu')).toBeInTheDocument();
  });

  it('labels days off, overtime and missing location', () => {
    render(
      <StatusBadge
        status={status({ overtime: 'PENDING', shortHours: null })}
        dayType="HOLIDAY"
        locationMissing
      />,
    );
    expect(screen.getByText('Hari libur')).toBeInTheDocument();
    expect(screen.getByText('Lembur')).toBeInTheDocument();
    expect(screen.getByText('Lokasi tidak tersedia')).toBeInTheDocument();
    expect(screen.queryByText('Tepat waktu')).not.toBeInTheDocument();
  });

  it('flags short hours and a missing check-out', () => {
    render(<StatusBadge status={status({ shortHours: true, missingCheckout: true })} />);
    expect(screen.getByText('Kurang jam')).toBeInTheDocument();
    expect(screen.getByText('Tidak checkout')).toBeInTheDocument();
  });
});
