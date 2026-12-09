import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import type { AttendanceDto, CorrectionRequest } from '@remcheck/contracts';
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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api';
import { messageFor } from '@/lib/errors';
import { addDays, formatWibDate, wibDate, wibHHmm, wibInstant } from '@/lib/wib';
import { useRequestCorrection } from './queries';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The attendance service refuses corrections on records older than this. */
export const CORRECTION_WINDOW_DAYS = 30;

export function isCorrectable(workDate: string, now = new Date()): boolean {
  return workDate >= addDays(wibDate(now), -CORRECTION_WINDOW_DAYS);
}

const schema = z.object({
  checkIn: z.string().regex(TIME, 'Isi jam masuk.'),
  checkOut: z.string().refine((v) => v === '' || TIME.test(v), 'Format jam tidak valid.'),
  reason: z
    .string()
    .trim()
    .min(5, 'Tulis alasan minimal 5 karakter.')
    .max(500, 'Alasan maksimal 500 karakter.'),
});

type Values = z.infer<typeof schema>;

/** Builds the request from what changed; null when nothing did. */
function toRequest(record: AttendanceDto, values: Values): CorrectionRequest | null {
  const request: CorrectionRequest = { attendanceId: record.id, reason: values.reason.trim() };
  if (values.checkIn !== wibHHmm(record.checkIn.at)) {
    request.proposedCheckInAt = wibInstant(record.workDate, values.checkIn);
  }
  const currentOut = record.checkOut ? wibHHmm(record.checkOut.at) : '';
  if (values.checkOut !== '' && values.checkOut !== currentOut) {
    request.proposedCheckOutAt = wibInstant(record.workDate, values.checkOut);
  }
  return request.proposedCheckInAt || request.proposedCheckOutAt ? request : null;
}

function CorrectionForm({ record, onDone }: { record: AttendanceDto; onDone(): void }) {
  const requestCorrection = useRequestCorrection();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      checkIn: wibHHmm(record.checkIn.at),
      checkOut: record.checkOut ? wibHHmm(record.checkOut.at) : '',
      reason: '',
    },
  });

  const onSubmit = (values: Values) => {
    const request = toRequest(record, values);
    if (!request) {
      setFailure('Ubah jam masuk atau jam pulang.');
      return;
    }
    setFailure(null);
    requestCorrection.mutate(request, {
      onSuccess: () => {
        toast.success('Pengajuan koreksi terkirim. HR dan IT akan meninjaunya.');
        onDone();
      },
      onError: (error) =>
        setFailure(messageFor(error instanceof ApiError ? error.code : 'INTERNAL')),
    });
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ['checkIn', 'Jam masuk'],
              ['checkOut', 'Jam pulang'],
            ] as const
          ).map(([name, label]) => (
            <FormField
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{label}</FormLabel>
                  <FormControl>
                    <Input type="time" className="h-11 tabular" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
        </div>
        <FormField
          control={form.control}
          name="reason"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Alasan</FormLabel>
              <FormControl>
                <Textarea
                  rows={3}
                  placeholder="Contoh: lupa absen pulang karena rapat sampai sore."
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
          <Button type="submit" disabled={requestCorrection.isPending}>
            {requestCorrection.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
            Kirim pengajuan
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

export function CorrectionDialog({
  record,
  onClose,
}: {
  record: AttendanceDto | null;
  onClose(): void;
}) {
  return (
    <Dialog open={record !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {record && (
          <>
            <DialogHeader>
              <DialogTitle>Ajukan koreksi</DialogTitle>
              <DialogDescription>
                {formatWibDate(record.workDate)}. Koreksi berlaku setelah disetujui HR dan IT.
              </DialogDescription>
            </DialogHeader>
            <CorrectionForm key={record.id} record={record} onDone={onClose} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
