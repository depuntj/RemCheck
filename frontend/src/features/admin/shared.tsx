import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError } from '@/lib/api';
import { messageFor } from '@/lib/errors';

export const errorText = (error: unknown) =>
  messageFor(error instanceof ApiError ? error.code : 'INTERNAL');

export function PageHeader({
  eyebrow,
  title,
  actions,
  children,
}: {
  eyebrow?: string;
  title: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {eyebrow && <p className="text-sm font-medium text-muted-foreground">{eyebrow}</p>}
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {children && <p className="mt-1 max-w-prose text-muted-foreground">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function ErrorPanel({ error, onRetry }: { error: unknown; onRetry(): void }) {
  return (
    <div className="rounded-xl border px-5 py-12 text-center">
      <p role="alert" className="text-sm text-missing">
        {errorText(error)}
      </p>
      <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
        Coba lagi
      </Button>
    </div>
  );
}

/** Filters kept in the query string, so a filtered view survives reloads and can be shared. */
export function useUrlFilters<K extends string>(defaults: Record<K, string>) {
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => [key, params.get(key) ?? fallback]),
  ) as Record<K, string>;

  const update = useCallback(
    (patch: Partial<Record<K, string>>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch) as [K, string | undefined][]) {
            if (!value || value === defaults[key]) next.delete(key);
            else next.set(key, value);
          }
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      ),
    // Defaults are literals at each call site, so a new object identity is not a new value.
    [setParams],
  );

  return [values, update] as const;
}

/** Confirms a delete; IN_USE and other refusals stay in the dialog in plain words. */
export function ConfirmDeleteDialog({
  subject,
  open,
  onClose,
  remove,
  invalidate,
}: {
  subject: string;
  open: boolean;
  onClose(): void;
  remove(): Promise<unknown>;
  invalidate: QueryKey;
}) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: remove,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: invalidate });
      toast.success(`${subject} dihapus.`);
      onClose();
    },
    onError: (error) => setFailure(errorText(error)),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setFailure(null);
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Hapus {subject}?</DialogTitle>
          <DialogDescription>
            Data yang dihapus tidak bisa dikembalikan dari sini.
          </DialogDescription>
        </DialogHeader>
        {failure && (
          <p role="alert" className="text-sm text-missing">
            {failure}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button
            variant="destructive"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
            Hapus
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
