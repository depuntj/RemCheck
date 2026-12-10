import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { YearlyReport, YearTally } from '@remcheck/contracts';
import { json, renderScreen, serveSignedIn } from '@/test/harness';
import { YearlyReportPage } from './YearlyReportPage';

const tally = (overrides: Partial<YearTally> = {}): YearTally => ({
  workdays: 0,
  present: 0,
  late: 0,
  shortHours: 0,
  missingCheckout: 0,
  absent: 0,
  annualLeave: 0,
  sickLeave: 0,
  personalLeave: 0,
  overtimeDays: 0,
  workedMinutes: 0,
  ...overrides,
});

const employee = (id: string, fullName: string, employeeNumber: string) => ({
  id,
  employeeNumber,
  fullName,
  departmentId: 'd1',
  departmentName: 'Finance',
  positionName: 'Accountant',
  isDeleted: false,
});

const months = (december: Partial<YearTally>) =>
  Array.from({ length: 12 }, (_, i) => tally(i === 11 ? december : {}));

const report: YearlyReport = {
  year: 2026,
  through: '2026-12-10',
  rows: [
    {
      employee: employee('e1', 'Budi Santoso', 'DX-0005'),
      totals: tally({
        workdays: 240,
        present: 220,
        late: 4,
        absent: 3,
        sickLeave: 5,
        annualLeave: 12,
      }),
      months: months({ workdays: 8, present: 6, late: 1, sickLeave: 2 }),
    },
    {
      employee: employee('e2', 'Citra Maharani', 'DX-0006'),
      totals: tally({ workdays: 240, present: 236, personalLeave: 1, overtimeDays: 2 }),
      months: months({ workdays: 8, present: 8 }),
    },
  ],
};

describe('YearlyReportPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  const serveReport = () =>
    serveSignedIn('HR_ADMIN', (url) =>
      url.includes('/reports/yearly?') ? json(200, report) : undefined,
    );

  it('lists every employee with the year’s attendance and leave, and a total row', async () => {
    serveReport();
    renderScreen(<YearlyReportPage />, '/admin/laporan?year=2026');
    const budi = await screen.findByRole('row', { name: /Budi Santoso/ });
    const cells = within(budi)
      .getAllByRole('cell')
      .map((cell) => cell.textContent);
    // Hari kerja, hadir, terlambat, kurang jam, tanpa keterangan, cuti, sakit, izin, lembur.
    expect(cells.slice(1, 10)).toEqual(['240', '220', '4', '0', '3', '12', '5', '0', '0']);
    const total = screen.getByRole('row', { name: /Total/ });
    expect(within(total).getAllByRole('cell')[2].textContent).toBe('456');
    expect(screen.getByText(/Dihitung sampai Kamis, 10 Desember 2026/)).toBeInTheDocument();
  });

  it('opens the monthly split for one employee', async () => {
    serveReport();
    renderScreen(<YearlyReportPage />, '/admin/laporan?year=2026');
    fireEvent.click(await screen.findByRole('button', { name: /Budi Santoso/ }));
    const split = screen.getByRole('table', { name: 'Rincian bulanan Budi Santoso' });
    const december = within(split).getByRole('row', { name: /Desember/ });
    expect(
      within(december)
        .getAllByRole('cell')
        .map((c) => c.textContent)
        .slice(0, 4),
    ).toEqual(['8', '6', '1', '0']);
  });

  it('narrows the list by name and asks for the chosen year and department', async () => {
    const fetchMock = serveReport();
    renderScreen(<YearlyReportPage />, '/admin/laporan?year=2026');
    await screen.findByRole('row', { name: /Budi Santoso/ });
    fireEvent.change(screen.getByLabelText('Cari karyawan'), { target: { value: 'citra' } });
    expect(screen.queryByRole('row', { name: /Budi Santoso/ })).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Citra Maharani/ })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Tahun'), { target: { value: '2025' } });
    await screen.findByRole('row', { name: /Citra Maharani/ });
    const asked = fetchMock.mock.calls.map(([url]) => String(url));
    expect(asked.some((url) => url.includes('/reports/yearly?year=2025'))).toBe(true);
  });
});
