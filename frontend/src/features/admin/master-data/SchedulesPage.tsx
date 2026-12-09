import { Plus } from 'lucide-react';
import type { Schedule, WorkScheduleDto } from '@remcheck/contracts';
import { latestOnTimeStart } from '@remcheck/contracts/schedule';
import { scheduleProblem, TimeWindowInput } from '@/components/TimeWindowInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { formatDuration, minutesToHHmm } from '@/lib/wib';
import { ConfirmDeleteDialog, PageHeader } from '../shared';
import { FormDialog, MasterTable } from './MasterTable';
import { deleteMaster, masterKey, useMasterList } from './queries';
import { useEditor } from './useEditor';

const clock = (minutes: number) => minutesToHHmm(minutes).replace(':', '.');

const REGULER: Schedule = {
  windowStart: 7 * 60,
  windowEnd: 18 * 60,
  minWorkMinutes: 8 * 60,
  toleranceMinutes: 15,
};

type Draft = { name: string; isDefault: boolean; schedule: Schedule };

export function SchedulesPage() {
  const schedules = useMasterList('work-schedules');
  const editor = useEditor({
    resource: 'work-schedules',
    noun: 'Jadwal',
    blank: { name: '', isDefault: false, schedule: REGULER } satisfies Draft,
    fromRow: ({
      name,
      isDefault,
      windowStart,
      windowEnd,
      minWorkMinutes,
      toleranceMinutes,
    }: WorkScheduleDto) => ({
      name,
      isDefault,
      schedule: { windowStart, windowEnd, minWorkMinutes, toleranceMinutes },
    }),
    toInput: (draft) => ({
      name: draft.name.trim(),
      isDefault: draft.isDefault,
      ...draft.schedule,
    }),
    // TimeWindowInput shows schedule problems itself; only the name is reported here.
    validate: (draft) =>
      draft.name.trim().length < 2
        ? 'Isi nama jadwal.'
        : scheduleProblem(draft.schedule)
          ? 'Perbaiki jam kerja di atas.'
          : null,
  });

  return (
    <div className="mx-auto w-full max-w-4xl">
      <PageHeader
        eyebrow="Data master"
        title="Jadwal kerja"
        actions={
          <Button onClick={() => editor.open()}>
            <Plus aria-hidden />
            Tambah jadwal
          </Button>
        }
      >
        Karyawan bisa masuk kapan saja di dalam jendela kerja, selama jam kerjanya terpenuhi sebelum
        jendela ditutup.
      </PageHeader>
      <MasterTable
        rows={schedules.data}
        query={schedules}
        label={(row) => row.name}
        empty="Belum ada jadwal kerja."
        onEdit={(row) => editor.open(row)}
        onDelete={(row) => editor.setDeleting(row)}
        columns={[
          {
            key: 'name',
            header: 'Nama',
            cell: (row) => (
              <span className="font-medium">
                {row.name}
                {row.isDefault && (
                  <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                    Bawaan
                  </span>
                )}
              </span>
            ),
          },
          {
            key: 'window',
            header: 'Jendela kerja',
            className: 'tabular whitespace-nowrap',
            cell: (row) => `${clock(row.windowStart)}–${clock(row.windowEnd)}`,
          },
          {
            key: 'min',
            header: 'Minimal',
            className: 'tabular whitespace-nowrap',
            cell: (row) => formatDuration(row.minWorkMinutes),
          },
          {
            key: 'latest',
            header: 'Paling lambat masuk',
            className: 'tabular whitespace-nowrap',
            cell: (row) => clock(latestOnTimeStart(row)),
          },
        ]}
      />
      <FormDialog
        open={editor.editing !== null}
        title={editor.isNew ? 'Tambah jadwal' : 'Ubah jadwal'}
        description="Perubahan berlaku untuk absen berikutnya; absensi lama tetap memakai jadwal saat itu."
        pending={editor.pending}
        failure={editor.failure}
        onSubmit={editor.submit}
        onClose={editor.close}
      >
        {editor.editing && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="schedule-name">Nama jadwal</Label>
              <Input
                id="schedule-name"
                value={editor.editing.draft.name}
                onChange={(e) => editor.change({ name: e.target.value })}
              />
            </div>
            <TimeWindowInput
              value={editor.editing.draft.schedule}
              onChange={(schedule) => editor.change({ schedule })}
            />
            <div className="flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
              <div>
                <Label htmlFor="schedule-default">Jadwal bawaan</Label>
                <p className="text-sm text-muted-foreground">
                  Dipakai karyawan baru bila tidak dipilih lain.
                </p>
              </div>
              <Switch
                id="schedule-default"
                checked={editor.editing.draft.isDefault}
                onCheckedChange={(isDefault) => editor.change({ isDefault })}
              />
            </div>
          </>
        )}
      </FormDialog>
      <ConfirmDeleteDialog
        subject={editor.deleting ? `jadwal ${editor.deleting.name}` : 'jadwal'}
        open={editor.deleting !== null}
        onClose={() => editor.setDeleting(null)}
        remove={() => deleteMaster('work-schedules', editor.deleting!.id)}
        invalidate={masterKey('work-schedules')}
      />
    </div>
  );
}
