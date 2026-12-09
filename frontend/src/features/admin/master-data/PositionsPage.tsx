import { Plus } from 'lucide-react';
import type { PositionDto } from '@remcheck/contracts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { ConfirmDeleteDialog, PageHeader } from '../shared';
import { FormDialog, MasterTable } from './MasterTable';
import { deleteMaster, masterKey, useMasterList } from './queries';
import { useEditor } from './useEditor';

export function PositionsPage() {
  const positions = useMasterList('positions');
  const departments = useMasterList('departments');
  const editor = useEditor({
    resource: 'positions',
    noun: 'Jabatan',
    blank: { name: '', departmentId: '' },
    fromRow: (row: PositionDto) => ({ name: row.name, departmentId: row.departmentId }),
    toInput: (draft) => ({ name: draft.name.trim(), departmentId: draft.departmentId }),
    validate: (draft) =>
      draft.name.trim().length < 2
        ? 'Isi nama jabatan.'
        : draft.departmentId
          ? null
          : 'Pilih departemen.',
  });
  const sorted =
    positions.data &&
    [...positions.data].sort(
      (a, b) => a.departmentName.localeCompare(b.departmentName) || a.name.localeCompare(b.name),
    );

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        eyebrow="Data master"
        title="Jabatan"
        actions={
          <Button onClick={() => editor.open()}>
            <Plus aria-hidden />
            Tambah jabatan
          </Button>
        }
      />
      <MasterTable
        rows={sorted}
        query={positions}
        label={(row) => row.name}
        empty="Belum ada jabatan."
        onEdit={(row) => editor.open(row)}
        onDelete={(row) => editor.setDeleting(row)}
        columns={[
          {
            key: 'name',
            header: 'Jabatan',
            cell: (row) => <span className="font-medium">{row.name}</span>,
          },
          { key: 'dept', header: 'Departemen', cell: (row) => row.departmentName },
        ]}
      />
      <FormDialog
        open={editor.editing !== null}
        title={editor.isNew ? 'Tambah jabatan' : 'Ubah jabatan'}
        pending={editor.pending}
        failure={editor.failure}
        onSubmit={editor.submit}
        onClose={editor.close}
      >
        {editor.editing && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="position-name">Nama jabatan</Label>
              <Input
                id="position-name"
                value={editor.editing.draft.name}
                onChange={(e) => editor.change({ name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="position-dept">Departemen</Label>
              <NativeSelect
                id="position-dept"
                value={editor.editing.draft.departmentId}
                onChange={(e) => editor.change({ departmentId: e.target.value })}
              >
                <option value="">Pilih departemen</option>
                {departments.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
        )}
      </FormDialog>
      <ConfirmDeleteDialog
        subject={editor.deleting ? `jabatan ${editor.deleting.name}` : 'jabatan'}
        open={editor.deleting !== null}
        onClose={() => editor.setDeleting(null)}
        remove={() => deleteMaster('positions', editor.deleting!.id)}
        invalidate={masterKey('positions')}
      />
    </div>
  );
}
