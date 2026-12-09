import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { TodayView } from '@remcheck/contracts';
import { CameraCapture } from '@/components/CameraCapture';
import { LocationCapture, type Fix } from '@/components/LocationCapture';
import { TodayCard } from '@/components/TodayCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { messageFor } from '@/lib/errors';
import { formatWibTime } from '@/lib/wib';
import { useCheck, useToday, type CheckKind } from './queries';

/** Errors that only mean the screen was behind the server: today is reloaded, nothing failed. */
const STALE_STATE = new Set(['ALREADY_CHECKED_IN', 'NO_OPEN_ATTENDANCE']);

type Located = { status: 'pending' } | { status: 'done'; fix: Fix | null };

function CaptureScreen({
  kind,
  today,
  onClose,
}: {
  kind: CheckKind;
  today: TodayView;
  onClose(): void;
}) {
  const check = useCheck();
  const [located, setLocated] = useState<Located>({ status: 'pending' });
  const verb = kind === 'check-in' ? 'masuk' : 'pulang';

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !check.isPending) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [check.isPending, onClose]);

  const send = (photo: Blob) => {
    if (located.status !== 'done') return;
    check.mutate(
      { kind, photo, location: located.fix },
      {
        onSuccess: (record) => {
          const at = kind === 'check-in' ? record.checkIn.at : record.checkOut?.at;
          toast.success(`Absen ${verb} tercatat${at ? ` pukul ${formatWibTime(at)}` : ''}.`);
          onClose();
        },
        onError: (error) => {
          const code = error instanceof ApiError ? error.code : 'INTERNAL';
          if (STALE_STATE.has(code)) {
            toast.info(messageFor(code));
            onClose();
          } else {
            toast.error(messageFor(code));
          }
        },
      },
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Absen ${verb}`}
      className="fixed inset-0 z-50 flex flex-col bg-black"
    >
      <CameraCapture
        onCapture={send}
        confirmLabel={`Kirim absen ${verb}`}
        confirmDisabled={located.status !== 'done'}
        confirmBusy={check.isPending}
      >
        <Button
          variant="ghost"
          size="icon"
          aria-label="Batal"
          disabled={check.isPending}
          onClick={onClose}
          className="fixed top-[max(1rem,env(safe-area-inset-top))] right-4 rounded-full bg-black/40 text-white hover:bg-black/60 hover:text-white"
        >
          <X />
        </Button>
        <p className="text-3xl font-bold tabular">Absen {verb}</p>
        <LocationCapture
          required={today.locationRequired}
          onResult={(fix) => setLocated({ status: 'done', fix })}
          className="mt-2"
        />
      </CameraCapture>
    </div>
  );
}

export function CheckInPage() {
  const today = useToday();
  const [capturing, setCapturing] = useState<CheckKind | null>(null);

  if (today.isPending) {
    return (
      <div className="dark flex flex-1 flex-col justify-end gap-4 bg-background px-6 pb-6">
        <Skeleton className="h-20 w-56" />
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-6 h-12 w-full" />
      </div>
    );
  }

  if (today.isError) {
    return (
      <div className="dark flex flex-1 flex-col justify-end bg-background px-6 pb-6 text-foreground">
        <p role="alert" className="text-lg font-semibold">
          {messageFor(today.error instanceof ApiError ? today.error.code : 'INTERNAL')}
        </p>
        <Button size="xl" variant="secondary" className="mt-6" onClick={() => void today.refetch()}>
          Coba lagi
        </Button>
      </div>
    );
  }

  return (
    <>
      <TodayCard today={today.data} onAction={setCapturing} />
      {capturing && (
        <CaptureScreen kind={capturing} today={today.data} onClose={() => setCapturing(null)} />
      )}
    </>
  );
}
