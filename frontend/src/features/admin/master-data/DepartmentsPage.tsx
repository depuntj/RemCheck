import { Plus } from 'lucide-react';
import type { DepartmentDto } from '@remcheck/contracts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDeleteDialog, PageHeader } from '../shared';
import { FormDialog, MasterTable } from './MasterTable';
import { deleteMaster, masterKey, useMasterList } from './queries';
import { useEditor } from './useEditor';

export function DepartmentsPage() {
  const departments = useMasterList('departments');
  const editor = useEditor({
    resource: 'departments',
    noun: 'Departemen',
    blank: { name: '', code: '' },
    fromRow: (row: DepartmentDto) => ({ name: row.name, code: row.code }),
    toInput: (draft) => ({ name: draft.name.trim(), code: draft.code.trim().toUpperCase() }),
    validate: (draft) =>
      draft.name.trim().length < 2
        ? 'Isi nama departemen.'
        : /^[A-Za-z0-9-]{2,20}$/.test(draft.code.trim())
          ? null
          : 'Kode 2–20 huruf, angka, atau tanda hubung.',
  });

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        eyebrow="Data master"
        title="Departemen"
        actions={
          <Button onClick={() => editor.open()}>
            <Plus aria-hidden />
            Tambah departemen
          </Button>
        }
      />
      <MasterTable
        rows={departments.data}
        query={departments}
        label={(row) => row.name}
        empty="Belum ada departemen."
        onEdit={(row) => editor.open(row)}
        onDelete={(row) => editor.setDeleting(row)}
        columns={[
          {
            key: 'name',
            header: 'Nama',
            cell: (row) => <span className="font-medium">{row.name}</span>,
          },
          { key: 'code', header: 'Kode', className: 'tabular', cell: (row) => row.code },
        ]}
      />
      <FormDialog
        open={editor.editing !== null}
        title={editor.isNew ? 'Tambah departemen' : 'Ubah departemen'}
        pending={editor.pending}
        failure={editor.failure}
        onSubmit={editor.submit}
        onClose={editor.close}
      >
        {editor.editing && (
          <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
            <div className="space-y-1.5">
              <Label htmlFor="dept-name">Nama</Label>
              <Input
                id="dept-name"
                value={editor.editing.draft.name}
                onChange={(e) => editor.change({ name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dept-code">Kode</Label>
              <Input
                id="dept-code"
                className="uppercase tabular"
                value={editor.editing.draft.code}
                onChange={(e) => editor.change({ code: e.target.value })}
              />
            </div>
          </div>
        )}
      </FormDialog>
      <ConfirmDeleteDialog
        subject={editor.deleting ? `departemen ${editor.deleting.name}` : 'departemen'}
        open={editor.deleting !== null}
        onClose={() => editor.setDeleting(null)}
        remove={() => deleteMaster('departments', editor.deleting!.id)}
        invalidate={masterKey('departments')}
      />
    </div>
  );
}
