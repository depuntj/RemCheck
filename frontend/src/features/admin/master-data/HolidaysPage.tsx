import { ChevronLeft, ChevronRight, Plus, Repeat } from 'lucide-react';
import type { HolidayDto } from '@remcheck/contracts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import { formatWibDate, wibDate } from '@/lib/wib';
import { MONTHS } from '../reports/measures';
import { ConfirmDeleteDialog, PageHeader, useUrlFilters } from '../shared';
import { FormDialog, MasterTable } from './MasterTable';
import { deleteMaster, masterKey, useHolidays } from './queries';
import { useEditor } from './useEditor';

interface Draft {
  date: string;
  name: string;
  annual: boolean;
  /** Two digits each, or empty until picked; used when `annual` is on. */
  month: string;
  day: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Days in a month, counting 29 February so an annual leap-day holiday can be set. */
const daysIn = (month: string) => new Date(Date.UTC(2000, Number(month) || 1, 0)).getUTCDate();
const isRealDate = (date: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;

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
    blank: { date: '', name: '', annual: false, month: '', day: '' } satisfies Draft,
    fromRow: (row: HolidayDto): Draft => ({
      date: row.date,
      name: row.name,
      annual: row.annual,
      month: row.date.slice(5, 7),
      day: row.date.slice(8, 10),
    }),
    toInput: (draft: Draft) => ({
      // The server keeps only the day and month of an annual holiday; 2000 is a leap year.
      date: draft.annual ? `2000-${draft.month}-${draft.day}` : draft.date,
      name: draft.name.trim(),
      annual: draft.annual,
    }),
    validate: (draft: Draft) =>
      draft.annual && (!draft.month || !draft.day)
        ? 'Pilih tanggal dan bulan.'
        : !draft.annual && !isRealDate(draft.date)
          ? 'Isi tanggal.'
          : draft.name.trim().length < 2
            ? 'Isi nama hari libur.'
            : null,
  });
  const setAnnual = (annual: boolean, draft: Draft) => {
    if (annual) {
      const fromDate = isRealDate(draft.date);
      editor.change({
        annual,
        month: fromDate ? draft.date.slice(5, 7) : draft.month,
        day: fromDate ? draft.date.slice(8, 10) : draft.day,
      });
      return;
    }
    const date = `${year}-${draft.month}-${draft.day}`;
    editor.change({ annual, date: isRealDate(date) ? date : draft.date });
  };
  const sorted = holidays.data && [...holidays.data].sort((a, b) => a.date.localeCompare(b.date));
  const draft = editor.editing?.draft;

  return (
    <div className="w-full max-w-3xl">
      <PageHeader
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
            cell: (row) => (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium">{row.name}</span>
                {row.annual && (
                  <span className="inline-flex h-6 items-center gap-1 rounded-full bg-gold/20 px-2.5 text-xs font-semibold text-gold-ink">
                    <Repeat className="size-3" aria-hidden />
                    Setiap tahun
                  </span>
                )}
              </span>
            ),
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
        {draft && (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="holiday-name">Nama</Label>
              <Input
                id="holiday-name"
                value={draft.name}
                onChange={(e) => editor.change({ name: e.target.value })}
              />
            </div>
            <div className="flex items-start justify-between gap-4 rounded-lg border px-4 py-3">
              <div className="space-y-0.5">
                <Label htmlFor="holiday-annual">Setiap tahun</Label>
                <p id="holiday-annual-hint" className="text-sm text-muted-foreground">
                  Libur di tanggal dan bulan yang sama tiap tahun, misalnya 17 Agustus.
                </p>
              </div>
              <Switch
                id="holiday-annual"
                aria-describedby="holiday-annual-hint"
                checked={draft.annual}
                onCheckedChange={(annual) => setAnnual(annual, draft)}
              />
            </div>
            {draft.annual ? (
              <div className="grid grid-cols-[6rem_1fr] gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="holiday-day">Tanggal</Label>
                  <NativeSelect
                    id="holiday-day"
                    className="tabular"
                    value={draft.day}
                    onChange={(e) => editor.change({ day: e.target.value })}
                  >
                    <option value="" disabled>
                      –
                    </option>
                    {Array.from({ length: daysIn(draft.month) }, (_, i) => (
                      <option key={i} value={pad(i + 1)}>
                        {i + 1}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="holiday-month">Bulan</Label>
                  <NativeSelect
                    id="holiday-month"
                    value={draft.month}
                    onChange={(e) => {
                      const month = e.target.value;
                      const day = Number(draft.day) > daysIn(month) ? '' : draft.day;
                      editor.change({ month, day });
                    }}
                  >
                    <option value="" disabled>
                      Pilih bulan
                    </option>
                    {MONTHS.map((name, i) => (
                      <option key={name} value={pad(i + 1)}>
                        {name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 sm:max-w-44">
                <Label htmlFor="holiday-date">Tanggal</Label>
                <Input
                  id="holiday-date"
                  type="date"
                  className="tabular"
                  value={draft.date}
                  onChange={(e) => editor.change({ date: e.target.value })}
                />
              </div>
            )}
          </div>
        )}
      </FormDialog>
      <ConfirmDeleteDialog
        subject={
          editor.deleting
            ? editor.deleting.annual
              ? `hari libur tahunan ${editor.deleting.name} dari semua tahun`
              : `hari libur ${editor.deleting.name}`
            : 'hari libur'
        }
        open={editor.deleting !== null}
        onClose={() => editor.setDeleting(null)}
        remove={() => deleteMaster('holidays', editor.deleting!.id)}
        invalidate={masterKey('holidays')}
      />
    </div>
  );
}
