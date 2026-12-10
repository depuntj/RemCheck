import { LoaderCircle } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { toast } from 'sonner';
import type { EmployeeDto } from '@remcheck/contracts';
import { MAX_ANNUAL_LEAVE_DAYS } from '@remcheck/contracts/leave';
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
import { errorText } from '../shared';
import { useSetLeaveAllowance } from './queries';

const RANGE_HINT = `Isi 0 sampai ${MAX_ANNUAL_LEAVE_DAYS} hari.`;

export function LeaveAllowanceDialog({
  employee,
  open,
  onClose,
}: {
  employee: EmployeeDto;
  open: boolean;
  onClose(): void;
}) {
  const save = useSetLeaveAllowance(employee.id);
  const [value, setValue] = useState(String(employee.annualLeaveDays));
  const [problem, setProblem] = useState<string | null>(null);

  const close = () => {
    setValue(String(employee.annualLeaveDays));
    setProblem(null);
    save.reset();
    onClose();
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const days = Number(value);
    if (
      value.trim() === '' ||
      !Number.isInteger(days) ||
      days < 0 ||
      days > MAX_ANNUAL_LEAVE_DAYS
    ) {
      setProblem(RANGE_HINT);
      return;
    }
    save.mutate(days, {
      onSuccess: () => {
        toast.success(`Jatah cuti ${employee.fullName} menjadi ${days} hari.`);
        onClose();
      },
      onError: (error) => setProblem(errorText(error)),
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>Jatah cuti tahunan</DialogTitle>
            <DialogDescription>
              Dipakai untuk menghitung sisa cuti {employee.fullName} tahun ini. Cuti yang sudah
              disetujui tetap terhitung.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-5 space-y-1.5">
            <Label htmlFor="leave-allowance">Hari per tahun</Label>
            <Input
              id="leave-allowance"
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_ANNUAL_LEAVE_DAYS}
              className="w-28 tabular"
              value={value}
              aria-invalid={problem !== null}
              aria-describedby="leave-allowance-hint"
              onChange={(event) => {
                setValue(event.target.value);
                setProblem(null);
              }}
            />
            <p
              id="leave-allowance-hint"
              role={problem ? 'alert' : undefined}
              className={problem ? 'text-sm text-missing' : 'text-sm text-muted-foreground'}
            >
              {problem ?? RANGE_HINT}
            </p>
          </div>
          <DialogFooter className="mt-6">
            <Button type="button" variant="outline" onClick={close}>
              Batal
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
