import { Camera, ImageUp, LoaderCircle, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { compressImage, drawToJpeg } from '@/lib/image';

type Phase =
  | { kind: 'starting' }
  | { kind: 'live' }
  | { kind: 'fallback'; reason: 'denied' | 'missing' | 'unsupported' }
  | { kind: 'preview'; blob: Blob; url: string };

const FALLBACK_COPY = {
  denied: 'Akses kamera ditolak. Kamu tetap bisa mengambil foto lewat tombol di bawah.',
  missing: 'Kamera tidak ditemukan. Ambil atau pilih foto lewat tombol di bawah.',
  unsupported: 'Browser ini tidak bisa membuka kamera langsung. Ambil foto lewat tombol di bawah.',
};

function reasonFor(error: unknown): 'denied' | 'missing' {
  return error instanceof DOMException &&
    (error.name === 'NotAllowedError' || error.name === 'SecurityError')
    ? 'denied'
    : 'missing';
}

/**
 * Full-bleed selfie capture. The camera only runs while the viewfinder is live: it is released
 * on preview and on unmount, so the phone's camera light never stays on after the photo.
 */
export function CameraCapture({
  onCapture,
  confirmLabel = 'Pakai foto',
  confirmDisabled = false,
  confirmBusy = false,
  children,
}: {
  onCapture(photo: Blob): void;
  confirmLabel?: string;
  /** Holds the confirm button, e.g. until a required location is known. */
  confirmDisabled?: boolean;
  /** Shows the confirm button working and locks retake. */
  confirmBusy?: boolean;
  /** Drawn over the viewfinder, e.g. the clock anchored low-left. */
  children?: ReactNode;
}) {
  const inputId = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'starting' });
  const [working, setWorking] = useState(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async (isCancelled: () => boolean) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase({ kind: 'fallback', reason: 'unsupported' });
      return;
    }
    setPhase({ kind: 'starting' });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      });
      if (isCancelled()) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }
      setPhase({ kind: 'live' });
    } catch (error) {
      if (!isCancelled()) setPhase({ kind: 'fallback', reason: reasonFor(error) });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void start(() => cancelled);
    return () => {
      cancelled = true;
      stop();
    };
  }, [start, stop]);

  useEffect(
    () => () => {
      if (phase.kind === 'preview') URL.revokeObjectURL(phase.url);
    },
    [phase],
  );

  const showPreview = (blob: Blob) => {
    stop();
    setPhase({ kind: 'preview', blob, url: URL.createObjectURL(blob) });
  };

  const snap = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    setWorking(true);
    try {
      showPreview(await drawToJpeg(video, video.videoWidth, video.videoHeight));
    } finally {
      setWorking(false);
    }
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setWorking(true);
    try {
      showPreview(await compressImage(file));
    } finally {
      setWorking(false);
    }
  };

  // Asks for the camera again; a refusal lands back on the file picker with its reason.
  const retake = () => void start(() => false);

  const fallback = phase.kind === 'fallback' ? phase : null;

  return (
    <div className="dark relative isolate flex flex-1 flex-col overflow-hidden bg-background text-foreground">
      <video
        ref={videoRef}
        playsInline
        muted
        aria-label="Pratinjau kamera"
        className={
          phase.kind === 'live' || phase.kind === 'starting'
            ? 'absolute inset-0 -z-10 size-full -scale-x-100 object-cover'
            : 'hidden'
        }
      />
      {phase.kind === 'preview' && (
        <img
          src={phase.url}
          alt="Foto yang akan dikirim"
          className="absolute inset-0 -z-10 size-full object-cover"
        />
      )}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-gradient-to-t from-black/80 via-black/35 to-transparent"
      />

      {phase.kind === 'starting' && (
        <p role="status" className="m-auto flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
          Membuka kamera…
        </p>
      )}

      {fallback && (
        <div className="m-auto max-w-xs px-6 pt-16 text-center">
          <ImageUp className="mx-auto size-10 text-muted-foreground" aria-hidden />
          <p className="mt-4 text-sm text-muted-foreground">{FALLBACK_COPY[fallback.reason]}</p>
        </div>
      )}

      <div className="relative mt-auto px-6 pb-6">
        {children}

        {phase.kind === 'live' && (
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={() => void snap()}
              disabled={working}
              aria-label="Ambil foto"
              className="grid size-[76px] place-items-center rounded-full border-4 border-white/90 transition-transform active:scale-95 focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
            >
              <span className="size-[60px] rounded-full bg-white" />
            </button>
          </div>
        )}

        {fallback && (
          <div className="mt-6">
            <input
              id={inputId}
              type="file"
              accept="image/*"
              capture="user"
              className="peer sr-only"
              onChange={(event) => void pick(event.target.files?.[0])}
            />
            <label
              htmlFor={inputId}
              className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-6 text-base font-medium text-primary-foreground peer-focus-visible:ring-4 peer-focus-visible:ring-ring"
            >
              {working ? (
                <LoaderCircle className="size-5 animate-spin" aria-hidden />
              ) : (
                <Camera className="size-5" aria-hidden />
              )}
              Ambil atau pilih foto
            </label>
          </div>
        )}

        {phase.kind === 'preview' && (
          <div className="mt-6 grid grid-cols-[auto_1fr] gap-3">
            <Button
              variant="secondary"
              size="xl"
              onClick={retake}
              disabled={confirmBusy}
              className="bg-white/15 text-white hover:bg-white/25"
            >
              <RotateCcw aria-hidden />
              Ulangi
            </Button>
            <Button
              size="xl"
              disabled={confirmDisabled || confirmBusy}
              onClick={() => onCapture(phase.blob)}
            >
              {confirmBusy && <LoaderCircle className="animate-spin" aria-hidden />}
              {confirmLabel}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
