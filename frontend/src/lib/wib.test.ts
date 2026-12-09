import { describe, expect, it } from 'vitest';
import { formatWibDate, formatWibTime, hhmmToMinutes, minutesToHHmm } from './wib';

describe('formatWibTime', () => {
  it('shows the Jakarta wall-clock time with a dot separator', () => {
    expect(formatWibTime('2026-12-09T08:20:00Z')).toBe('15.20');
  });

  it('crosses midnight into the next WIB day', () => {
    expect(formatWibTime('2026-12-09T17:05:00Z')).toBe('00.05');
  });
});

describe('formatWibDate', () => {
  it('names the weekday and month in Indonesian', () => {
    expect(formatWibDate('2026-12-09T08:20:00Z')).toBe('Rabu, 9 Desember 2026');
  });

  it('reads a plain work date without shifting it a day', () => {
    expect(formatWibDate('2026-08-17')).toBe('Senin, 17 Agustus 2026');
  });

  it('uses the WIB date for instants late in the UTC day', () => {
    expect(formatWibDate('2026-12-31T18:00:00Z')).toBe('Jumat, 1 Januari 2027');
  });
});

describe('minutes and HH:mm', () => {
  it('formats minutes of the day', () => {
    expect(minutesToHHmm(0)).toBe('00:00');
    expect(minutesToHHmm(905)).toBe('15:05');
  });

  it('round-trips', () => {
    expect(hhmmToMinutes(minutesToHHmm(905))).toBe(905);
    expect(hhmmToMinutes('07:30')).toBe(450);
  });

  it('rejects malformed input', () => {
    expect(() => hhmmToMinutes('7.30')).toThrow();
    expect(() => hhmmToMinutes('24:00')).toThrow();
  });
});
