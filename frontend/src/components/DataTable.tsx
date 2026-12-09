import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from 'cn';
import type { Page } from '@remcheck/contracts';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell(row: T): ReactNode;
  className?: string;
}

export type TableState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string; onRetry(): void }
  | { status: 'success'; page: Page<T>; refreshing?: boolean };

const SKELETON_ROWS = 6;

export function DataTable<T>({
  columns,
  rowKey,
  state,
  onPageChange,
  emptyState,
  onRowClick,
  rowLabel,
  toolbar,
  className,
}: {
  columns: Column<T>[];
  rowKey(row: T): string;
  state: TableState<T>;
  onPageChange(page: number): void;
  emptyState: ReactNode;
  /** Makes rows open something; keyboard users reach it through `rowLabel`. */
  onRowClick?(row: T): void;
  rowLabel?(row: T): string;
  toolbar?: ReactNode;
  className?: string;
}) {
  const page = state.status === 'success' ? state.page : null;
  const lastPage = page ? Math.max(1, Math.ceil(page.total / page.pageSize)) : 1;
  const busy = state.status === 'loading' || (state.status === 'success' && state.refreshing);

  return (
    <div className={cn('space-y-3', className)}>
      {toolbar}
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table aria-busy={busy ? 'true' : 'false'}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((column) => (
                <TableHead
                  key={column.key}
                  className={cn(
                    'h-10 text-xs font-semibold text-muted-foreground',
                    column.className,
                  )}
                >
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody className={cn(state.status === 'success' && state.refreshing && 'opacity-60')}>
            {state.status === 'loading' &&
              Array.from({ length: SKELETON_ROWS }, (_, i) => (
                <TableRow key={i} className="hover:bg-transparent">
                  {columns.map((column) => (
                    <TableCell key={column.key} className={column.className}>
                      <Skeleton className="h-4 w-[70%]" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}

            {state.status === 'error' && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columns.length} className="py-12 text-center">
                  <p role="alert" className="text-sm text-missing">
                    {state.message}
                  </p>
                  <Button variant="outline" size="sm" className="mt-3" onClick={state.onRetry}>
                    Coba lagi
                  </Button>
                </TableCell>
              </TableRow>
            )}

            {page?.items.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={columns.length}
                  className="py-12 text-center text-sm text-muted-foreground"
                >
                  {emptyState}
                </TableCell>
              </TableRow>
            )}

            {page?.items.map((row) => (
              <TableRow
                key={rowKey(row)}
                className={cn(onRowClick && 'cursor-pointer')}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key === 'Enter') onRowClick(row);
                      }
                    : undefined
                }
                tabIndex={onRowClick ? 0 : undefined}
                aria-label={rowLabel?.(row)}
              >
                {columns.map((column) => (
                  <TableCell key={column.key} className={cn('py-3', column.className)}>
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {page && page.total > 0 && (
        <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          <span className="tabular">
            {(page.page - 1) * page.pageSize + 1}–{Math.min(page.page * page.pageSize, page.total)}{' '}
            dari {page.total}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Halaman sebelumnya"
              disabled={page.page <= 1}
              onClick={() => onPageChange(page.page - 1)}
            >
              <ChevronLeft />
            </Button>
            <span className="px-2 tabular">
              {page.page} / {lastPage}
            </span>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Halaman berikutnya"
              disabled={page.page >= lastPage}
              onClick={() => onPageChange(page.page + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
