import { useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';
import { errorText } from '../shared';
import { useSaveMaster, type Resource, type Resources } from './queries';

/**
 * Create/edit/delete state for one master-data page. `validate` returns the problem in
 * plain words, or null when the draft can be sent.
 */
export function useEditor<R extends Resource, Draft>({
  resource,
  blank,
  fromRow,
  toInput,
  validate,
  noun,
}: {
  resource: R;
  blank: Draft;
  fromRow(row: Resources[R]['dto']): Draft;
  toInput(draft: Draft): Resources[R]['input'];
  validate(draft: Draft): string | null;
  noun: string;
}) {
  const save = useSaveMaster(resource);
  const [editing, setEditing] = useState<{ id?: string; draft: Draft } | null>(null);
  const [deleting, setDeleting] = useState<Resources[R]['dto'] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const open = (row?: Resources[R]['dto']) => {
    setFailure(null);
    setEditing(row ? { id: row.id, draft: fromRow(row) } : { draft: blank });
  };
  const close = () => setEditing(null);
  const change = (patch: Partial<Draft>) =>
    setEditing((current) => current && { ...current, draft: { ...current.draft, ...patch } });

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const problem = validate(editing.draft);
    if (problem) {
      setFailure(problem);
      return;
    }
    setFailure(null);
    save.mutate(
      { id: editing.id, input: toInput(editing.draft) },
      {
        onSuccess: () => {
          toast.success(editing.id ? `${noun} diperbarui.` : `${noun} ditambahkan.`);
          close();
        },
        onError: (error) => setFailure(errorText(error)),
      },
    );
  };

  return {
    editing,
    isNew: editing !== null && editing.id === undefined,
    open,
    close,
    change,
    submit,
    failure,
    pending: save.isPending,
    deleting,
    setDeleting,
  };
}
