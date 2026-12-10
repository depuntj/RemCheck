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
    <div className="flex min-h-dvh flex-col bg-background lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section
        aria-labelledby="login-title"
        className="dark relative flex flex-col overflow-hidden bg-background songket-field px-6 pt-12 pb-10 text-foreground sm:px-10 lg:min-h-dvh lg:px-16 lg:py-14"
      >
        <SongketBand className="absolute inset-x-0 top-0 opacity-70" />
        <Wordmark />
        <div className="mt-12 max-w-xl lg:mt-auto">
          <h1
            id="login-title"
            className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-7xl"
          >
            Absen dari mana saja.
          </h1>
          <p className="mt-4 max-w-md text-muted-foreground lg:text-lg">
            Masuk untuk absen masuk dan pulang dengan foto dan lokasi.
          </p>
        </div>
        <SongketBand className="absolute inset-x-0 bottom-0 hidden rotate-180 opacity-40 lg:block" />
      </section>

      <div className="flex flex-1 flex-col px-6 pt-10 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-10 lg:justify-center lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <h2 className="font-display text-3xl font-semibold tracking-tight">Masuk</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Gunakan email kantor dan kata sandimu.
          </p>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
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
                  className="rounded-lg border border-missing/25 bg-missing-soft px-3 py-2.5 text-sm text-missing"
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

          <details className="group mt-8 border-t pt-5 text-sm">
            <summary className="cursor-pointer rounded text-muted-foreground select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              Akun demo
            </summary>
            <p className="mt-3 text-muted-foreground">
              Kata sandi semua akun:{' '}
              <span className="font-medium text-foreground">{DEMO_PASSWORD}</span>
            </p>
            <ul className="mt-2 divide-y divide-border overflow-hidden rounded-lg border bg-card">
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
