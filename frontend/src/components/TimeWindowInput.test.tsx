import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TimeWindowInput } from './TimeWindowInput';

const partTime = { windowStart: 420, windowEnd: 1080, minWorkMinutes: 180, toleranceMinutes: 15 };

describe('TimeWindowInput', () => {
  it('shows the latest on-time check-in', () => {
    render(<TimeWindowInput value={partTime} onChange={() => {}} />);
    expect(screen.getByText('Paling lambat masuk 15.15')).toBeInTheDocument();
  });

  it('reports edits in minutes', () => {
    const onChange = vi.fn();
    render(<TimeWindowInput value={partTime} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Jam mulai'), { target: { value: '08:00' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...partTime, windowStart: 480 });
    fireEvent.change(screen.getByLabelText('Minimal jam kerja'), { target: { value: '4.5' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...partTime, minWorkMinutes: 270 });
  });

  it('warns when the minimum does not fit the window', () => {
    render(
      <TimeWindowInput value={{ ...partTime, minWorkMinutes: 12 * 60 }} onChange={() => {}} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Minimal jam kerja lebih panjang dari jendela kerja.',
    );
  });
});
