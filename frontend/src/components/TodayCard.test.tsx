import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { record, today } from '@/test/fixtures';
import { TodayCard } from './TodayCard';

const now = new Date('2026-12-09T04:25:00Z'); // 11.25 WIB

describe('TodayCard', () => {
  it('offers check-in before the day starts', () => {
    const onAction = vi.fn();
    render(<TodayCard today={today()} now={now} onAction={onAction} />);
    expect(screen.getByText('Rabu, 9 Desember 2026')).toBeInTheDocument();
    expect(screen.getByText(/07\.00–18\.00/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Absen masuk' }));
    expect(onAction).toHaveBeenCalledWith('check-in');
  });

  it('shows elapsed time and offers check-out once checked in', () => {
    const onAction = vi.fn();
    render(
      <TodayCard
        today={today({ state: 'CHECKED_IN', record: record() })}
        now={now}
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Masuk 08.05')).toBeInTheDocument();
    expect(screen.getByText('3 j 20 m bekerja')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Absen pulang' }));
    expect(onAction).toHaveBeenCalledWith('check-out');
  });

  it('has no action once the day is done', () => {
    render(
      <TodayCard
        today={today({
          state: 'DONE',
          record: record({
            checkOut: { ...record().checkIn, at: '2026-12-09T10:10:00Z' },
            workedMinutes: 545,
          }),
        })}
        now={now}
        onAction={() => {}}
      />,
    );
    expect(screen.queryByRole('button', { name: /Absen/ })).not.toBeInTheDocument();
    expect(screen.getByText('Pulang 17.10')).toBeInTheDocument();
  });

  it.each([
    ['2026-12-09T02:00:00Z', 'Paling lambat masuk 10.15 agar tepat waktu.'],
    ['2026-12-09T04:25:00Z', 'Sudah lewat 10.15: absen sekarang tercatat terlambat.'],
    [
      '2026-12-09T13:30:00Z',
      'Jendela kerja tutup pukul 18.00. Absen sekarang tercatat terlambat dan kurang jam.',
    ],
  ])('tells the truth about the deadline at %s', (at, copy) => {
    render(<TodayCard today={today()} now={new Date(at)} onAction={() => {}} />);
    expect(screen.getByText(copy)).toBeInTheDocument();
  });

  it('replaces check-in with the leave on a day of approved leave', () => {
    render(
      <TodayCard
        today={today({
          leave: { id: 'l1', type: 'ANNUAL', startDate: '2026-12-09', endDate: '2026-12-11' },
        })}
        now={now}
        onAction={() => {}}
      />,
    );
    expect(screen.getByText('Sedang cuti tahunan')).toBeInTheDocument();
    expect(screen.getByText(/sampai Jum, 11 Des/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Absen masuk' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Paling lambat masuk/)).not.toBeInTheDocument();
  });

  it('warns that a day off counts as overtime', () => {
    render(<TodayCard today={today({ dayType: 'WEEKEND' })} now={now} onAction={() => {}} />);
    expect(screen.getByText(/dihitung sebagai lembur/)).toBeInTheDocument();
  });
});
