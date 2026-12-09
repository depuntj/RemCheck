import { LoaderCircle, Pencil, Trash2 } from 'lucide-react';
import type { SubmitEvent, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { Column } from '@/components/DataTable';
import { ErrorPanel } from '../shared';

/** A short, unpaginated master-data list with edit and delete per row. */
export function MasterTable<T extends { id: string }>({
  rows,
  query,
  columns,
  label,
  empty,
  onEdit,
  onDelete,
}: {
  rows: T[] | undefined;
  query: { isPending: boolean; isError: boolean; error: unknown; refetch(): unknown };
  columns: Column<T>[];
  label(row: T): string;
  empty: ReactNode;
  onEdit(row: T): void;
  onDelete(row: T): void;
}) {
  if (query.isError) return <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />;
  if (rows?.length === 0) {
    return (
      <p className="rounded-xl border border-dashed px-5 py-12 text-center text-sm text-muted-foreground">
        {empty}
      </p>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table aria-busy={query.isPending}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((c) => (
              <TableHead key={c.key} className={c.className}>
                {c.header}
              </TableHead>
            ))}
            <TableHead className="w-24">
              <span className="sr-only">Aksi</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {query.isPending &&
            Array.from({ length: 4 }, (_, i) => (
              <TableRow key={i} className="hover:bg-transparent">
                {columns.map((c) => (
                  <TableCell key={c.key}>
                    <Skeleton className="h-4 w-[60%]" />
                  </TableCell>
                ))}
                <TableCell />
              </TableRow>
            ))}
          {rows?.map((row) => (
            <TableRow key={row.id}>
              {columns.map((c) => (
                <TableCell key={c.key} className={c.className}>
                  {c.cell(row)}
                </TableCell>
              ))}
              <TableCell className="text-right whitespace-nowrap">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Ubah ${label(row)}`}
                  onClick={() => onEdit(row)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Hapus ${label(row)}`}
                  className="text-muted-foreground hover:text-missing"
                  onClick={() => onDelete(row)}
                >
                  <Trash2 />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function FormDialog({
  open,
  title,
  description,
  pending,
  failure,
  onSubmit,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  pending: boolean;
  failure: string | null;
  onSubmit(event: SubmitEvent<HTMLFormElement>): void;
  onClose(): void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {children}
          {failure && (
            <p role="alert" className="text-sm text-missing">
              {failure}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <LoaderCircle className="animate-spin" aria-hidden />}
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
