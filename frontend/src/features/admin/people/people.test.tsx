import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EmployeeDay, EmployeeMonth, YearlyReport, YearTally } from '@remcheck/contracts';
import { employee, record } from '@/test/fixtures';
import { json, renderAt, serveSignedIn, type Handler } from '@/test/harness';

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

const dimas = employee();

const year: YearlyReport = {
  year: 2026,
  through: '2026-12-10',
  rows: [
    {
      employee: {
        id: dimas.id,
        employeeNumber: dimas.employeeNumber,
        fullName: dimas.fullName,
        departmentId: 'd1',
        departmentName: 'Marketing',
        positionName: 'Marketing Specialist',
        isDeleted: false,
      },
      totals: tally({ workdays: 230, present: 220, absent: 1, sickLeave: 1 }),
      months: Array.from({ length: 12 }, (_, i) =>
        tally(i === 11 ? { workdays: 8, present: 6, absent: 1, sickLeave: 1 } : {}),
      ),
    },
  ],
};

const day = (date: string, extra: Partial<EmployeeDay>): EmployeeDay => ({
  date,
  kind: 'UPCOMING',
  attendance: null,
  leaveType: null,
  holiday: null,
  ...extra,
});

const december: EmployeeMonth = {
  month: '2026-12',
  days: [
    day('2026-12-07', { kind: 'LEAVE', leaveType: 'SICK' }),
    day('2026-12-08', { kind: 'ABSENT' }),
    day('2026-12-09', {
      kind: 'PRESENT',
      attendance: record({
        id: 'a9',
        checkOut: { ...record().checkIn, at: '2026-12-09T10:10:00Z' },
        workedMinutes: 545,
      }),
    }),
    day('2026-12-12', { kind: 'WEEKEND' }),
    day('2026-12-25', { kind: 'HOLIDAY', holiday: 'Hari Raya Natal' }),
  ],
};

function api(extra: Handler = () => undefined): Handler {
  return (url, init) => {
    const path = new URL(url, 'http://test').pathname.replace(/^\/api/, '');
    if (path === `/employees/${dimas.id}` && !init?.method) return json(200, dimas);
    if (path === '/reports/yearly') return json(200, year);
    if (path === '/reports/employee-month') return json(200, december);
    return extra(url, init);
  };
}

describe('PersonPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the profile, the year by month and the chosen month day by day', async () => {
    serveSignedIn('IT_ADMIN', api());
    renderAt(`/admin/data-karyawan/${dimas.id}?bulan=2026-12`);

    expect(await screen.findByRole('heading', { name: 'Dimas Saputra' })).toBeInTheDocument();
    expect(screen.getByText('DX-0007')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ubah' })).not.toBeInTheDocument();

    const months = await screen.findByRole('table', { name: 'Rekap bulanan 2026' });
    expect(within(months).getByRole('button', { name: 'Desember' })).toHaveAttribute(
      'aria-current',
      'true',
    );

    const days = await screen.findByRole('table', { name: 'Absensi harian Desember 2026' });
    const rows = within(days).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Sakit');
    expect(rows[2]).toHaveTextContent('Alpa');
    expect(rows[3]).toHaveTextContent('08.05');
    expect(rows[3]).toHaveTextContent('17.10');
    expect(rows[4]).toHaveTextContent('Akhir pekan');
    expect(rows[5]).toHaveTextContent('Hari Raya Natal');
    expect(within(rows[3]).getByRole('link', { name: /Rincian absensi/ })).toHaveAttribute(
      'href',
      '/admin/absensi/a9',
    );
  });

  it('lets HR change the leave allowance', async () => {
    const saved = vi.fn();
    serveSignedIn(
      'HR_ADMIN',
      api((url, init) => {
        if (url.endsWith(`/employees/${dimas.id}/leave-allowance`) && init?.method === 'PATCH') {
          saved(JSON.parse(String(init.body)));
          return json(200, { ...dimas, annualLeaveDays: 15 });
        }
        return undefined;
      }),
    );
    renderAt(`/admin/data-karyawan/${dimas.id}?bulan=2026-12`);

    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    const input = await screen.findByLabelText('Hari per tahun');
    fireEvent.change(input, { target: { value: '61' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Isi 0 sampai 60 hari.');
    expect(saved).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(saved).toHaveBeenCalledWith({ days: 15 }));
  });
});
