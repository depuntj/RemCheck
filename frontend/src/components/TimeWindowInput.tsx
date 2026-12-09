import { useId } from 'react';
import type { Schedule } from '@remcheck/contracts';
import { latestOnTimeStart } from '@remcheck/contracts/schedule';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { hhmmToMinutes, minutesToHHmm } from '@/lib/wib';

const clock = (minutes: number) => minutesToHHmm(minutes).replace(':', '.');

/** Why a schedule cannot be saved, or null when it is coherent. */
export function scheduleProblem(value: Schedule): string | null {
  if (value.windowEnd <= value.windowStart) return 'Jam selesai harus setelah jam mulai.';
  if (value.minWorkMinutes <= 0) return 'Minimal jam kerja harus lebih dari 0.';
  if (value.minWorkMinutes > value.windowEnd - value.windowStart) {
    return 'Minimal jam kerja lebih panjang dari jendela kerja.';
  }
  return null;
}

export function TimeWindowInput({
  value,
  onChange,
  disabled,
}: {
  value: Schedule;
  onChange(next: Schedule): void;
  disabled?: boolean;
}) {
  const id = useId();
  const problem = scheduleProblem(value);
  const set = (patch: Partial<Schedule>) => onChange({ ...value, ...patch });
  const setTime = (key: 'windowStart' | 'windowEnd', raw: string) => {
    try {
      set({ [key]: hhmmToMinutes(raw) });
    } catch {
      // A half-typed time stays in the field until it parses.
    }
  };

  return (
    <fieldset className="space-y-3" disabled={disabled}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-start`}>Jam mulai</Label>
          <Input
            id={`${id}-start`}
            type="time"
            className="tabular"
            value={minutesToHHmm(value.windowStart)}
            onChange={(e) => setTime('windowStart', e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-end`}>Jam selesai</Label>
          <Input
            id={`${id}-end`}
            type="time"
            className="tabular"
            value={minutesToHHmm(value.windowEnd)}
            onChange={(e) => setTime('windowEnd', e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-min`}>Minimal jam kerja</Label>
          <Input
            id={`${id}-min`}
            type="number"
            inputMode="decimal"
            min={0.5}
            max={24}
            step={0.5}
            className="tabular"
            value={value.minWorkMinutes / 60}
            onChange={(e) => set({ minWorkMinutes: Math.round(Number(e.target.value) * 60) })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-tol`}>Toleransi (menit)</Label>
          <Input
            id={`${id}-tol`}
            type="number"
            inputMode="numeric"
            min={0}
            max={120}
            className="tabular"
            value={value.toleranceMinutes}
            onChange={(e) =>
              set({ toleranceMinutes: Math.max(0, Math.round(Number(e.target.value))) })
            }
          />
        </div>
      </div>
      {problem ? (
        <p role="alert" className="text-sm text-missing">
          {problem}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground tabular">
            Paling lambat masuk {clock(latestOnTimeStart(value))}
          </span>
          {' · '}
          pulang setelah {value.minWorkMinutes / 60} jam kerja, sebelum {clock(value.windowEnd)}
        </p>
      )}
    </fieldset>
  );
}
