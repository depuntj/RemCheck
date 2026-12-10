import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { SongketBand, Wordmark } from '@/components/Wordmark';
import { ApiError } from '@/lib/api';
import { landingFor, useAuth } from '@/lib/auth';
import { messageFor } from '@/lib/errors';

const schema = z.object({
  email: z.email('Masukkan alamat email yang valid.'),
  password: z.string().min(1, 'Masukkan kata sandi.'),
});
type Values = z.infer<typeof schema>;

const DEMO_PASSWORD = 'Password123!';
const DEMO_ACCOUNTS = [
  { email: 'budi@remcheck.test', who: 'Karyawan' },
  { email: 'hr1@remcheck.test', who: 'Admin HR' },
  { email: 'it1@remcheck.test', who: 'Admin IT' },
];

export function LoginPage() {
  const { status, user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  if (status === 'signed-in' && user) return <Navigate to={landingFor(user.role)} replace />;

  const onSubmit = async (values: Values) => {
    setFailure(null);
    try {
      const signedIn = await login(values.email.trim(), values.password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(
        signedIn.mustChangePassword ? '/ganti-password' : (from ?? landingFor(signedIn.role)),
        {
          replace: true,
        },
      );
    } catch (error) {
      setFailure(messageFor(error instanceof ApiError ? error.code : 'INTERNAL'));
    }
  };

  const fillDemo = (email: string) => {
    form.reset({ email, password: DEMO_PASSWORD });
    setFailure(null);
  };

  const submitting = form.formState.isSubmitting;

  return (
    <div className="dark relative flex min-h-dvh flex-col bg-background songket-field text-foreground">
      <SongketBand className="absolute inset-x-0 top-0 opacity-70" />
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col px-6 pt-10 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <Wordmark />

        <div className="mt-auto pt-16">
          <h1 className="text-5xl font-semibold tracking-tight text-balance">
            Absen dari mana saja.
          </h1>
          <p className="mt-3 text-muted-foreground">
            Masuk untuk absen masuk dan pulang dengan foto dan lokasi.
          </p>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="mt-8 space-y-4" noValidate>
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="username"
                        inputMode="email"
                        className="h-12 text-base"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Kata sandi</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        autoComplete="current-password"
                        className="h-12 text-base"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {failure && (
                <p
                  role="alert"
                  className="rounded-lg bg-missing/15 px-3 py-2.5 text-sm text-missing"
                >
                  {failure}
                </p>
              )}

              <Button type="submit" size="xl" className="w-full" disabled={submitting}>
                {submitting && <LoaderCircle className="animate-spin" aria-hidden />}
                {submitting ? 'Memeriksa…' : 'Masuk'}
              </Button>
            </form>
          </Form>

          <details className="group mt-8 text-sm">
            <summary className="cursor-pointer rounded text-muted-foreground select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              Akun demo
            </summary>
            <p className="mt-3 text-muted-foreground">
              Kata sandi semua akun:{' '}
              <span className="font-medium text-foreground">{DEMO_PASSWORD}</span>
            </p>
            <ul className="mt-2 divide-y divide-border rounded-lg border">
              {DEMO_ACCOUNTS.map((account) => (
                <li key={account.email}>
                  <button
                    type="button"
                    onClick={() => fillDemo(account.email)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                  >
                    <span className="truncate">{account.email}</span>
                    <span className="shrink-0 text-muted-foreground">{account.who}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    </div>
  );
}
