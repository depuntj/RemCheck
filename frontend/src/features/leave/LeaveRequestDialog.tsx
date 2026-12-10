import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import type { LeaveBalance, LeaveType } from '@remcheck/contracts';
import { LEAVE_TYPES } from '@remcheck/contracts/leave';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api';
import { messageFor } from '@/lib/errors';
import { addDays, wibDate } from '@/lib/wib';
import { LEAVE_TYPE_LABEL } from './labels';
import { useRequestLeave } from './queries';

/** Mirrors the attendance service, so most mistakes are caught before the request. */
export const LEAVE_BACKDATE_DAYS = 30;

const schema = z
  .object({
    type: z.enum(LEAVE_TYPES),
    startDate: z.string().min(1, 'Pilih tanggal mulai.'),
    endDate: z.string().min(1, 'Pilih tanggal selesai.'),
    reason: z
      .string()
      .trim()
      .min(5, 'Tulis alasan minimal 5 karakter.')
      .max(500, 'Alasan maksimal 500 karakter.'),
  })
  .refine((v) => v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
  })
  .refine((v) => v.startDate.slice(0, 4) === v.endDate.slice(0, 4), {
    path: ['endDate'],
    message: 'Cuti yang melewati tahun baru diajukan dua kali, satu per tahun.',
  });

type Values = z.infer<typeof schema>;

const LEAVE_HINT: Record<LeaveType, string> = {
  ANNUAL: 'Memotong jatah cuti tahunan.',
  SICK: 'Tidak memotong jatah cuti. Bisa diajukan setelah hari sakit.',
  PERSONAL: 'Keperluan pribadi; tidak memotong jatah cuti.',
};

function LeaveForm({ balance, onDone }: { balance: LeaveBalance | undefined; onDone(): void }) {
  const requestLeave = useRequestLeave();
  const [failure, setFailure] = useState<string | null>(null);
  const today = wibDate(new Date());
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { type: 'ANNUAL', startDate: today, endDate: today, reason: '' },
  });
  const type = form.watch('type');
  const startDate = form.watch('startDate');

  const onSubmit = (values: Values) => {
    setFailure(null);
    requestLeave.mutate(
      { ...values, reason: values.reason.trim() },
      {
        onSuccess: (leave) => {
          toast.success(`Pengajuan ${leave.days} hari kerja terkirim. HR akan meninjaunya.`);
          onDone();
        },
        onError: (error) =>
          setFailure(messageFor(error instanceof ApiError ? error.code : 'INTERNAL')),
      },
    );
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-5">
        <FormField
          control={form.control}
          name="type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Jenis</FormLabel>
              <FormControl>
                <NativeSelect className="[&_select]:h-11" {...field}>
                  {LEAVE_TYPES.map((value) => (
                    <option key={value} value={value}>
                      {LEAVE_TYPE_LABEL[value]}
                    </option>
                  ))}
                </NativeSelect>
              </FormControl>
              <FormDescription>
                {LEAVE_HINT[type]}
                {type === 'ANNUAL' && balance && ` Sisa ${balance.remaining} hari.`}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-2 gap-3">
          <FormField
            control={form.control}
            name="startDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Mulai</FormLabel>
                <FormControl>
                  <Input
                    type="date"
                    className="h-11 tabular"
                    min={addDays(today, -LEAVE_BACKDATE_DAYS)}
                    {...field}
                    onChange={(event) => {
                      field.onChange(event);
                      // Keep the range valid when the start moves past the end.
                      if (event.target.value > form.getValues('endDate')) {
                        form.setValue('endDate', event.target.value);
                      }
                    }}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="endDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Selesai</FormLabel>
                <FormControl>
                  <Input type="date" className="h-11 tabular" min={startDate} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <p className="-mt-2 text-sm text-muted-foreground">
          Akhir pekan dan hari libur tidak dihitung.
        </p>
        <FormField
          control={form.control}
          name="reason"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Alasan</FormLabel>
              <FormControl>
                <Textarea
                  rows={3}
                  placeholder="Contoh: pulang kampung untuk acara keluarga."
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {failure && (
          <p role="alert" className="text-sm text-missing">
            {failure}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onDone}>
            Batal
          </Button>
          <Button type="submit" disabled={requestLeave.isPending}>
            {requestLeave.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
            Kirim pengajuan
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

export function LeaveRequestDialog({
  open,
  balance,
  onClose,
}: {
  open: boolean;
  balance: LeaveBalance | undefined;
  onClose(): void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ajukan cuti</DialogTitle>
          <DialogDescription>Cuti berlaku setelah disetujui HR.</DialogDescription>
        </DialogHeader>
        {open && <LeaveForm balance={balance} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}
