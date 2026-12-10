import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { employee } from '@/test/fixtures';
import { json, renderScreen, serveSignedIn } from '@/test/harness';
import { EmployeeFormDialog } from './EmployeeFormDialog';

let patched: unknown;

beforeEach(() => {
  patched = undefined;
  serveSignedIn('HR_ADMIN', (url, init) => {
    if (url.endsWith('/departments'))
      return json(200, [{ id: 'd1', name: 'Marketing', code: 'MKT' }]);
    if (url.endsWith('/positions')) {
      return json(200, [
        { id: 'p1', name: 'Marketing Specialist', departmentId: 'd1', departmentName: 'Marketing' },
      ]);
    }
    if (url.endsWith('/work-schedules')) {
      return json(200, [
        {
          id: 's1',
          name: 'Reguler',
          isDefault: true,
          windowStart: 420,
          windowEnd: 1080,
          minWorkMinutes: 480,
          toleranceMinutes: 15,
        },
      ]);
    }
    if (url.endsWith('/employees/e7') && init?.method === 'PATCH') {
      patched = JSON.parse(String(init.body));
      return json(200, employee());
    }
    return undefined;
  });
});

afterEach(() => vi.unstubAllGlobals());

async function openCustom() {
  renderScreen(<EmployeeFormDialog open employee={employee()} onClose={() => {}} />);
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByRole('option', { name: 'Marketing Specialist' });
  fireEvent.click(within(dialog).getByRole('radio', { name: 'Kustom' }));
  return dialog;
}

describe('EmployeeFormDialog', () => {
  it('rejects a custom schedule that ends before it starts', async () => {
    const dialog = await openCustom();
    fireEvent.change(within(dialog).getByLabelText('Jam selesai'), { target: { value: '06:00' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));

    expect(
      await within(dialog).findByText('Jam selesai harus setelah jam mulai.'),
    ).toBeInTheDocument();
    expect(patched).toBeUndefined();
  });

  it('requires every custom schedule field', async () => {
    const dialog = await openCustom();
    fireEvent.change(within(dialog).getByLabelText('Minimal jam kerja'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));

    expect(
      await within(dialog).findByText('Minimal jam kerja harus lebih dari 0.'),
    ).toBeInTheDocument();
    expect(patched).toBeUndefined();
  });

  it('saves a custom schedule with the location rule', async () => {
    const dialog = await openCustom();
    fireEvent.change(within(dialog).getByLabelText('Jam mulai'), { target: { value: '09:00' } });
    fireEvent.change(within(dialog).getByLabelText('Jam selesai'), { target: { value: '15:00' } });
    fireEvent.change(within(dialog).getByLabelText('Minimal jam kerja'), {
      target: { value: '4' },
    });
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Wajib lokasi' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));

    await waitFor(() =>
      expect(patched).toMatchObject({
        scheduleMode: 'CUSTOM',
        scheduleId: null,
        customSchedule: {
          windowStart: 540,
          windowEnd: 900,
          minWorkMinutes: 240,
          toleranceMinutes: 15,
        },
        locationRequired: true,
      }),
    );
  });

  it("saves the employee's own annual leave allowance and refuses an impossible one", async () => {
    renderScreen(<EmployeeFormDialog open employee={employee()} onClose={() => {}} />);
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('option', { name: 'Marketing Specialist' });
    const allowance = within(dialog).getByLabelText('Jatah cuti tahunan');
    expect(allowance).toHaveValue(12);

    fireEvent.change(allowance, { target: { value: '61' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    expect(await within(dialog).findByText('Isi 0 sampai 60 hari.')).toBeInTheDocument();
    expect(patched).toBeUndefined();

    fireEvent.change(allowance, { target: { value: '15' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(patched).toMatchObject({ annualLeaveDays: 15 }));
  });
});
