import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { landingFor, useAuth } from '@/lib/auth';
import { messageFor } from '@/lib/errors';

const MIN_LENGTH = 8;

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Masukkan kata sandi saat ini.'),
    newPassword: z.string().min(MIN_LENGTH, `Minimal ${MIN_LENGTH} karakter.`).max(200),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Kata sandi baru tidak sama.',
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'Pilih kata sandi yang berbeda dari sebelumnya.',
  });
type Values = z.infer<typeof schema>;

export function ChangePasswordPage() {
  const { user, changePassword, logout } = useAuth();
  const navigate = useNavigate();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });
  if (!user) return null;

  const onSubmit = async ({ currentPassword, newPassword }: Values) => {
    setFailure(null);
    try {
      await changePassword({ currentPassword, newPassword });
      toast.success('Kata sandi diganti.');
      navigate(landingFor(user.role), { replace: true });
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'INTERNAL';
      setFailure(code === 'INVALID_CREDENTIALS' ? 'Kata sandi saat ini salah.' : messageFor(code));
    }
  };

  const fields = [
    { name: 'currentPassword', label: 'Kata sandi saat ini', autoComplete: 'current-password' },
    { name: 'newPassword', label: 'Kata sandi baru', autoComplete: 'new-password' },
    { name: 'confirmPassword', label: 'Ulangi kata sandi baru', autoComplete: 'new-password' },
  ] as const;

  return (
    <div className="mx-auto w-full max-w-sm px-6 py-12">
      <h1 className="text-2xl font-bold tracking-tight">Ganti kata sandi</h1>
      <p className="mt-2 text-muted-foreground">
        {user.mustChangePassword
          ? 'Akunmu masih memakai kata sandi sementara. Ganti dulu sebelum melanjutkan.'
          : 'Gunakan kata sandi yang tidak kamu pakai di tempat lain.'}
      </p>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-8 space-y-5" noValidate>
          {fields.map((item) => (
            <FormField
              key={item.name}
              control={form.control}
              name={item.name}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{item.label}</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      autoComplete={item.autoComplete}
                      className="h-11"
                      {...field}
                    />
                  </FormControl>
                  {item.name === 'newPassword' && (
                    <FormDescription>Minimal {MIN_LENGTH} karakter.</FormDescription>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}

          {failure && (
            <p role="alert" className="rounded-lg bg-missing-soft px-3 py-2.5 text-sm text-missing">
              {failure}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && <LoaderCircle className="animate-spin" aria-hidden />}
            Simpan kata sandi
          </Button>
          {user.mustChangePassword && (
            <Button type="button" variant="ghost" className="w-full" onClick={() => void logout()}>
              Keluar
            </Button>
          )}
        </form>
      </Form>
    </div>
  );
}
