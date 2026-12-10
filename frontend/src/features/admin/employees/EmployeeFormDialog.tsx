import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import type { EmployeeDto, EmployeeInput, Schedule } from '@remcheck/contracts';
import { ANNUAL_LEAVE_DAYS, MAX_ANNUAL_LEAVE_DAYS } from '@remcheck/contracts/leave';
import { ROLES } from '@remcheck/contracts/roles';
import { scheduleProblem, TimeWindowInput } from '@/components/TimeWindowInput';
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
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/roles';
import { cn } from 'cn';
import { errorText } from '../shared';
import { useMasterList } from '../master-data/queries';
import { useSaveEmployee, type NewEmployee } from './queries';

const REGULER: Schedule = {
  windowStart: 7 * 60,
  windowEnd: 18 * 60,
  minWorkMinutes: 8 * 60,
  toleranceMinutes: 15,
};

const schema = z
  .object({
    employeeNumber: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9-]{1,20}$/, 'Maksimal 20 huruf, angka, atau tanda hubung.'),
    fullName: z.string().trim().min(2, 'Isi nama lengkap.').max(120),
    email: z.email('Email tidak valid.').max(160),
    phone: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\+?[0-9 -]{6,20}$/.test(v), 'Nomor telepon tidak valid.'),
    departmentId: z.string().min(1, 'Pilih departemen.'),
    positionId: z.string().min(1, 'Pilih jabatan.'),
    hireDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Isi tanggal masuk.'),
    annualLeaveDays: z
      .string()
      .refine(
        (v) => /^\d+$/.test(v) && Number(v) <= MAX_ANNUAL_LEAVE_DAYS,
        `Isi 0 sampai ${MAX_ANNUAL_LEAVE_DAYS} hari.`,
      ),
    scheduleMode: z.enum(['NAMED', 'CUSTOM']),
    scheduleId: z.string(),
    customSchedule: z.custom<Schedule>(),
    locationRequired: z.boolean(),
    password: z.string(),
    role: z.enum(ROLES),
    isNew: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.scheduleMode === 'NAMED' && !v.scheduleId) {
      ctx.addIssue({ code: 'custom', path: ['scheduleId'], message: 'Pilih jadwal.' });
    }
    if (v.scheduleMode === 'CUSTOM' && scheduleProblem(v.customSchedule)) {
      // TimeWindowInput already shows the problem beside the fields.
      ctx.addIssue({ code: 'custom', path: ['customSchedule'], message: '' });
    }
    if (v.isNew && v.password.length < 8) {
      ctx.addIssue({ code: 'custom', path: ['password'], message: 'Minimal 8 karakter.' });
    }
  });

type Values = z.infer<typeof schema>;

function defaultsFor(employee: EmployeeDto | null): Values {
  return {
    employeeNumber: employee?.employeeNumber ?? '',
    fullName: employee?.fullName ?? '',
    email: employee?.email ?? '',
    phone: employee?.phone ?? '',
    departmentId: employee?.department.id ?? '',
    positionId: employee?.position.id ?? '',
    hireDate: employee?.hireDate ?? '',
    annualLeaveDays: String(employee?.annualLeaveDays ?? ANNUAL_LEAVE_DAYS),
    scheduleMode: employee?.scheduleMode ?? 'NAMED',
    scheduleId: employee?.scheduleId ?? '',
    customSchedule: employee?.schedule ?? REGULER,
    locationRequired: employee?.locationRequired ?? false,
    password: '',
    role: 'EMPLOYEE',
    isNew: employee === null,
  };
}

function toInput(values: Values): EmployeeInput {
  const custom = values.scheduleMode === 'CUSTOM';
  return {
    employeeNumber: values.employeeNumber.trim(),
    fullName: values.fullName.trim(),
    email: values.email.trim(),
    phone: values.phone.trim() || null,
    departmentId: values.departmentId,
    positionId: values.positionId,
    hireDate: values.hireDate,
    annualLeaveDays: Number(values.annualLeaveDays),
    scheduleMode: values.scheduleMode,
    scheduleId: custom ? null : values.scheduleId,
    customSchedule: custom ? values.customSchedule : null,
    locationRequired: values.locationRequired,
  };
}

function ScheduleModeToggle({
  value,
  onChange,
}: {
  value: Values['scheduleMode'];
  onChange(next: Values['scheduleMode']): void;
}) {
  const name = useId();
  const options = [
    { value: 'NAMED', label: 'Jadwal bernama' },
    { value: 'CUSTOM', label: 'Kustom' },
  ] as const;
  return (
    <div
      role="radiogroup"
      aria-label="Jenis jadwal"
      className="inline-flex rounded-lg bg-muted p-1"
    >
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            'cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring',
            value === option.value
              ? 'bg-background text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

function EmployeeForm({ employee, onDone }: { employee: EmployeeDto | null; onDone(): void }) {
  const { user } = useAuth();
  const departments = useMasterList('departments');
  const positions = useMasterList('positions');
  const schedules = useMasterList('work-schedules');
  const save = useSaveEmployee();
  const [failure, setFailure] = useState<string | null>(null);
  const scheduleHeadingId = useId();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: defaultsFor(employee),
  });
  const [departmentId, positionId, scheduleMode] = useWatch({
    control: form.control,
    name: ['departmentId', 'positionId', 'scheduleMode'],
  });
  const positionsHere = (positions.data ?? []).filter((p) => p.departmentId === departmentId);

  useEffect(() => {
    if (positions.data && positionId && !positionsHere.some((p) => p.id === positionId)) {
      form.setValue('positionId', '');
    }
  }, [departmentId, positionId, positions.data, positionsHere, form]);

  const onSubmit = (values: Values) => {
    setFailure(null);
    const input: EmployeeInput | NewEmployee = employee
      ? toInput(values)
      : { ...toInput(values), password: values.password, role: values.role };
    save.mutate(
      { id: employee?.id, input },
      {
        onSuccess: (saved) => {
          toast.success(
            employee ? `${saved.fullName} diperbarui.` : `${saved.fullName} ditambahkan.`,
          );
          onDone();
        },
        onError: (error) => setFailure(errorText(error)),
      },
    );
  };

  const text = (
    name: 'employeeNumber' | 'fullName' | 'email' | 'phone' | 'hireDate',
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...props} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-6">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="sr-only">Data karyawan</legend>
          {text('fullName', 'Nama lengkap', { autoComplete: 'off' })}
          {text('employeeNumber', 'Nomor karyawan', { className: 'tabular' })}
          {text('email', 'Email', { type: 'email', autoComplete: 'off' })}
          {text('phone', 'Telepon (opsional)', { type: 'tel', inputMode: 'tel' })}
          <FormField
            control={form.control}
            name="departmentId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Departemen</FormLabel>
                <FormControl>
                  <NativeSelect {...field}>
                    <option value="">Pilih departemen</option>
                    {departments.data?.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </NativeSelect>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="positionId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Jabatan</FormLabel>
                <FormControl>
                  <NativeSelect {...field} disabled={!departmentId}>
                    <option value="">
                      {departmentId ? 'Pilih jabatan' : 'Pilih departemen dulu'}
                    </option>
                    {positionsHere.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </NativeSelect>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {text('hireDate', 'Tanggal masuk', { type: 'date', className: 'tabular' })}
          <FormField
            control={form.control}
            name="annualLeaveDays"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Jatah cuti tahunan</FormLabel>
                <div className="flex items-center gap-2">
                  <FormControl>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={MAX_ANNUAL_LEAVE_DAYS}
                      className="w-24 tabular"
                      {...field}
                    />
                  </FormControl>
                  <span className="text-sm text-muted-foreground">hari kerja per tahun</span>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
        </fieldset>

        <fieldset aria-labelledby={scheduleHeadingId} className="space-y-3 border-t pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* A <legend> must be the fieldset's first child, so a heading names the group. */}
            <h3 id={scheduleHeadingId} className="font-semibold">
              Jadwal kerja
            </h3>
            <Controller
              control={form.control}
              name="scheduleMode"
              render={({ field }) => (
                <ScheduleModeToggle value={field.value} onChange={field.onChange} />
              )}
            />
          </div>
          {scheduleMode === 'NAMED' ? (
            <FormField
              control={form.control}
              name="scheduleId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Jadwal</FormLabel>
                  <FormControl>
                    <NativeSelect {...field}>
                      <option value="">Pilih jadwal</option>
                      {schedules.data?.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : (
            <Controller
              control={form.control}
              name="customSchedule"
              render={({ field }) => (
                <TimeWindowInput value={field.value} onChange={field.onChange} />
              )}
            />
          )}
          <FormField
            control={form.control}
            name="locationRequired"
            render={({ field }) => (
              <FormItem className="flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
                <div>
                  <FormLabel>Wajib lokasi</FormLabel>
                  <FormDescription>Absen ditolak bila lokasi tidak dibagikan.</FormDescription>
                </div>
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
              </FormItem>
            )}
          />
        </fieldset>

        {!employee && (
          <fieldset className="grid gap-4 border-t pt-5 sm:grid-cols-2">
            <legend className="mb-3 font-semibold">Akun</legend>
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Kata sandi awal</FormLabel>
                  <FormControl>
                    <Input type="text" autoComplete="off" {...field} />
                  </FormControl>
                  <FormDescription>Diganti karyawan saat pertama masuk.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {user?.role === 'IT_ADMIN' && (
              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Peran</FormLabel>
                    <FormControl>
                      <NativeSelect {...field}>
                        {ROLES.map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABEL[role]}
                          </option>
                        ))}
                      </NativeSelect>
                    </FormControl>
                  </FormItem>
                )}
              />
            )}
          </fieldset>
        )}

        {failure && (
          <p role="alert" className="text-sm text-missing">
            {failure}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onDone}>
            Batal
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
            Simpan
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

export function EmployeeFormDialog({
  open,
  employee,
  onClose,
}: {
  open: boolean;
  employee: EmployeeDto | null;
  onClose(): void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{employee ? `Ubah ${employee.fullName}` : 'Tambah karyawan'}</DialogTitle>
          <DialogDescription>
            {employee
              ? 'Perubahan jadwal berlaku untuk absen berikutnya; absensi lama tetap memakai jadwal saat itu.'
              : 'Akun dibuat bersamaan dengan data karyawan.'}
          </DialogDescription>
        </DialogHeader>
        {open && <EmployeeForm key={employee?.id ?? 'new'} employee={employee} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}
