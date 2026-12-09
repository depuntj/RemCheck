import { KeyRound, LoaderCircle, Lock, LockOpen, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { AccountDto, Role } from '@remcheck/contracts';
import { ROLES } from '@remcheck/contracts/roles';
import { DataTable, type Column, type TableState } from '@/components/DataTable';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/roles';
import { formatWibShort } from '@/lib/wib';
import { errorText, PageHeader, useUrlFilters } from '../shared';
import { useAccountAction, useAccounts, type AccountAction } from './queries';

const MIN_PASSWORD = 8;
const SEARCH_DELAY_MS = 300;

function ResetPasswordDialog({
  account,
  onClose,
}: {
  account: AccountDto | null;
  onClose(): void;
}) {
  const action = useAccountAction();
  const [password, setPassword] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const close = () => {
    setPassword('');
    setFailure(null);
    onClose();
  };
  const submit = () => {
    if (!account) return;
    if (password.length < MIN_PASSWORD) {
      setFailure(`Minimal ${MIN_PASSWORD} karakter.`);
      return;
    }
    action.mutate(
      { kind: 'reset-password', userId: account.userId, password },
      {
        onSuccess: () => {
          toast.success(
            `Kata sandi ${account.fullName} direset. Berikan kata sandi sementara itu kepadanya.`,
          );
          close();
        },
        onError: (error) => setFailure(errorText(error)),
      },
    );
  };

  return (
    <Dialog open={account !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reset kata sandi</DialogTitle>
          <DialogDescription>
            {account?.fullName} wajib menggantinya saat masuk berikutnya. Sesi yang sedang aktif
            diakhiri.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="reset-password">Kata sandi sementara</Label>
          <Input
            id="reset-password"
            type="text"
            autoComplete="off"
            value={password}
            aria-invalid={failure !== null}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        {failure && (
          <p role="alert" className="text-sm text-missing">
            {failure}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            Batal
          </Button>
          <Button disabled={action.isPending} onClick={submit}>
            {action.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
            Reset kata sandi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AccountsPage() {
  const { user } = useAuth();
  const [filters, setFilters] = useUrlFilters({ q: '', page: '1' });
  const [search, setSearch] = useState(filters.q);
  const page = Math.max(1, Number(filters.page) || 1);
  const accounts = useAccounts(page, filters.q);
  const action = useAccountAction();
  const [resetting, setResetting] = useState<AccountDto | null>(null);

  useEffect(() => {
    if (search === filters.q) return;
    const timer = window.setTimeout(() => setFilters({ q: search.trim() }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search, filters.q, setFilters]);

  const run = (next: AccountAction, done: string) =>
    action.mutate(next, {
      onSuccess: () => toast.success(done),
      onError: (error) => toast.error(errorText(error)),
    });

  const columns: Column<AccountDto>[] = [
    {
      key: 'name',
      header: 'Akun',
      cell: (row) => (
        <div className="min-w-44">
          <p className="font-medium">
            {row.fullName}
            {row.userId === user?.userId && (
              <span className="ml-2 text-xs font-normal text-muted-foreground">(kamu)</span>
            )}
          </p>
          <p className="text-xs text-muted-foreground">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Peran',
      cell: (row) =>
        row.userId === user?.userId ? (
          ROLE_LABEL[row.role]
        ) : (
          <NativeSelect
            aria-label={`Peran ${row.fullName}`}
            value={row.role}
            disabled={action.isPending}
            className="w-36"
            onChange={(event) => {
              const role = event.target.value as Role;
              run(
                { kind: 'role', userId: row.userId, role },
                `${row.fullName} sekarang ${ROLE_LABEL[role]}.`,
              );
            }}
          >
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABEL[role]}
              </option>
            ))}
          </NativeSelect>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) =>
        row.isLocked ? (
          <span className="inline-flex h-6 items-center gap-1 rounded-full bg-missing/12 px-2.5 text-xs font-semibold text-missing">
            <Lock className="size-3" aria-hidden />
            Terkunci
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">Aktif</span>
        ),
    },
    {
      key: 'last-login',
      header: 'Terakhir masuk',
      className: 'tabular whitespace-nowrap',
      cell: (row) => (row.lastLoginAt ? formatWibShort(row.lastLoginAt) : 'Belum pernah'),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Aksi</span>,
      className: 'text-right whitespace-nowrap',
      cell: (row) =>
        row.userId === user?.userId ? null : (
          <div className="flex justify-end gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={action.isPending}
              onClick={() =>
                row.isLocked
                  ? run({ kind: 'unlock', userId: row.userId }, `Akun ${row.fullName} dibuka.`)
                  : run({ kind: 'lock', userId: row.userId }, `Akun ${row.fullName} dikunci.`)
              }
            >
              {row.isLocked ? <LockOpen aria-hidden /> : <Lock aria-hidden />}
              {row.isLocked ? 'Buka kunci' : 'Kunci'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setResetting(row)}>
              <KeyRound aria-hidden />
              Reset sandi
            </Button>
          </div>
        ),
    },
  ];

  const state: TableState<AccountDto> = accounts.isError
    ? {
        status: 'error',
        message: errorText(accounts.error),
        onRetry: () => void accounts.refetch(),
      }
    : accounts.data
      ? { status: 'success', page: accounts.data, refreshing: accounts.isPlaceholderData }
      : { status: 'loading' };

  return (
    <div className="mx-auto w-full max-w-6xl">
      <PageHeader eyebrow="Admin IT" title="Akun">
        Peran menentukan akses. Akun sendiri tidak bisa diubah dari sini.
      </PageHeader>
      <DataTable
        columns={columns}
        rowKey={(row) => row.userId}
        state={state}
        onPageChange={(next) => setFilters({ page: String(next) })}
        emptyState={filters.q ? 'Tidak ada akun yang cocok.' : 'Belum ada akun.'}
        toolbar={
          <form
            role="search"
            aria-label="Cari akun"
            className="max-w-md space-y-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              setFilters({ q: search.trim() });
            }}
          >
            <Label htmlFor="account-search">Cari</Label>
            <div className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="account-search"
                type="search"
                placeholder="Nama atau email"
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </form>
        }
      />
      <ResetPasswordDialog account={resetting} onClose={() => setResetting(null)} />
    </div>
  );
}
