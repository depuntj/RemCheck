import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { HolidayDto } from '@remcheck/contracts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatWibDate, wibDate } from '@/lib/wib';
import { ConfirmDeleteDialog, PageHeader, useUrlFilters } from '../shared';
import { FormDialog, MasterTable } from './MasterTable';
import { deleteMaster, masterKey, useHolidays } from './queries';
import { useEditor } from './useEditor';

export function HolidaysPage() {
  const thisYear = Number(wibDate(new Date()).slice(0, 4));
  const [filters, setFilters] = useUrlFilters({ tahun: String(thisYear) });
  const year =
    Number(filters.tahun) >= 2000 && Number(filters.tahun) <= 2100
      ? Number(filters.tahun)
      : thisYear;
  const holidays = useHolidays(year);
  const editor = useEditor({
    resource: 'holidays',
    noun: 'Hari libur',
    blank: { date: '', name: '' },
    fromRow: (row: HolidayDto) => ({ date: row.date, name: row.name }),
    toInput: (draft) => ({ date: draft.date, name: draft.name.trim() }),
    validate: (draft) =>
      !/^\d{4}-\d{2}-\d{2}$/.test(draft.date)
        ? 'Isi tanggal.'
        : draft.name.trim().length < 2
          ? 'Isi nama hari libur.'
          : null,
  });
  const sorted = holidays.data && [...holidays.data].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        eyebrow="Data master"
        title={`Hari libur ${year}`}
        actions={
          <>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon"
                aria-label="Tahun sebelumnya"
                onClick={() => setFilters({ tahun: String(year - 1) })}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="Tahun berikutnya"
                onClick={() => setFilters({ tahun: String(year + 1) })}
              >
                <ChevronRight />
              </Button>
            </div>
            <Button onClick={() => editor.open()}>
              <Plus aria-hidden />
              Tambah hari libur
            </Button>
          </>
        }
      >
        Absensi di hari libur dihitung sebagai lembur dan menunggu tinjauan HR.
      </PageHeader>
      <MasterTable
        rows={sorted}
        query={holidays}
        label={(row) => row.name}
        empty={`Belum ada hari libur di ${year}.`}
        onEdit={(row) => editor.open(row)}
        onDelete={(row) => editor.setDeleting(row)}
        columns={[
          {
            key: 'date',
            header: 'Tanggal',
            className: 'whitespace-nowrap tabular',
            cell: (row) => formatWibDate(row.date),
          },
          {
            key: 'name',
            header: 'Nama',
            cell: (row) => <span className="font-medium">{row.name}</span>,
          },
        ]}
      />
      <FormDialog
        open={editor.editing !== null}
        title={editor.isNew ? 'Tambah hari libur' : 'Ubah hari libur'}
        pending={editor.pending}
        failure={editor.failure}
        onSubmit={editor.submit}
        onClose={editor.close}
      >
        {editor.editing && (
          <div className="grid gap-4 sm:grid-cols-[11rem_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor="holiday-date">Tanggal</Label>
              <Input
                id="holiday-date"
                type="date"
                className="tabular"
                value={editor.editing.draft.date}
                onChange={(e) => editor.change({ date: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="holiday-name">Nama</Label>
              <Input
                id="holiday-name"
                value={editor.editing.draft.name}
                onChange={(e) => editor.change({ name: e.target.value })}
              />
            </div>
          </div>
        )}
      </FormDialog>
      <ConfirmDeleteDialog
        subject={editor.deleting ? `hari libur ${editor.deleting.name}` : 'hari libur'}
        open={editor.deleting !== null}
        onClose={() => editor.setDeleting(null)}
        remove={() => deleteMaster('holidays', editor.deleting!.id)}
        invalidate={masterKey('holidays')}
      />
    </div>
  );
}
