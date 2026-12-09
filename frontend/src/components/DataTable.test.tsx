import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type Column } from './DataTable';

interface Row {
  id: string;
  name: string;
}

const columns: Column<Row>[] = [{ key: 'name', header: 'Nama', cell: (row) => row.name }];
const rows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `${i}`, name: `Orang ${i}` }));

describe('DataTable', () => {
  it('renders rows and pages through the server results', () => {
    const onPageChange = vi.fn();
    render(
      <DataTable
        columns={columns}
        rowKey={(r) => r.id}
        state={{ status: 'success', page: { items: rows(20), total: 45, page: 1, pageSize: 20 } }}
        onPageChange={onPageChange}
        emptyState="Kosong"
      />,
    );
    expect(screen.getAllByRole('row')).toHaveLength(21);
    expect(screen.getByText('1–20 dari 45')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Halaman sebelumnya' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Halaman berikutnya' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('shows the empty state', () => {
    render(
      <DataTable
        columns={columns}
        rowKey={(r) => r.id}
        state={{ status: 'success', page: { items: [], total: 0, page: 1, pageSize: 20 } }}
        onPageChange={() => {}}
        emptyState="Tidak ada absensi untuk filter ini."
      />,
    );
    expect(screen.getByText('Tidak ada absensi untuk filter ini.')).toBeInTheDocument();
  });

  it('offers a retry when loading failed', () => {
    const onRetry = vi.fn();
    render(
      <DataTable
        columns={columns}
        rowKey={(r) => r.id}
        state={{ status: 'error', message: 'Layanan sedang tidak bisa dihubungi.', onRetry }}
        onPageChange={() => {}}
        emptyState="Kosong"
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Layanan sedang tidak bisa dihubungi.');
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('marks itself busy while loading', () => {
    render(
      <DataTable
        columns={columns}
        rowKey={(r) => r.id}
        state={{ status: 'loading' }}
        onPageChange={() => {}}
        emptyState="Kosong"
      />,
    );
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
  });
});
