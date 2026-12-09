import { LoaderCircle, MapPin, MapPinOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';

export interface Fix {
  lat: number;
  lng: number;
  accuracyM: number;
}

type State =
  | { kind: 'locating' }
  | { kind: 'fixed'; fix: Fix }
  | { kind: 'failed'; reason: 'denied' | 'unavailable' };

const OPTIONS: PositionOptions = { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 };

function allowSteps(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) {
    return 'Buka Pengaturan › Privasi & Keamanan › Layanan Lokasi › Safari, pilih "Saat Menggunakan App", lalu kembali ke sini.';
  }
  if (/Android/.test(ua)) {
    return 'Ketuk ikon di kiri bilah alamat › Izin › Lokasi › Izinkan. Pastikan lokasi (GPS) ponsel aktif.';
  }
  return 'Klik ikon di kiri bilah alamat, izinkan Lokasi untuk situs ini, lalu coba lagi.';
}

/**
 * Asks for one high-accuracy fix. When location is optional a refusal resolves to `null`;
 * when it is required the refusal blocks with steps to allow it, and nothing resolves.
 */
export function LocationCapture({
  required,
  onResult,
  className,
}: {
  required: boolean;
  onResult(fix: Fix | null): void;
  className?: string;
}) {
  const [state, setState] = useState<State>({ kind: 'locating' });
  const report = useRef(onResult);
  report.current = onResult;

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      setState({ kind: 'failed', reason: 'unavailable' });
      if (!required) report.current(null);
      return;
    }
    setState({ kind: 'locating' });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const fix = {
          lat: coords.latitude,
          lng: coords.longitude,
          accuracyM: Math.round(coords.accuracy),
        };
        setState({ kind: 'fixed', fix });
        report.current(fix);
      },
      (error) => {
        setState({ kind: 'failed', reason: error.code === 1 ? 'denied' : 'unavailable' });
        if (!required) report.current(null);
      },
      OPTIONS,
    );
  }, [required]);

  useEffect(locate, [locate]);

  if (state.kind === 'failed' && required) {
    return (
      <div role="alert" className={cn('rounded-xl bg-missing/15 p-4 text-sm', className)}>
        <p className="flex items-center gap-2 font-semibold text-missing">
          <MapPinOff className="size-4" aria-hidden />
          Lokasi wajib untuk akunmu
        </p>
        <p className="mt-2 text-foreground">
          {state.reason === 'denied'
            ? allowSteps()
            : 'Lokasi belum didapat. Pastikan lokasi ponsel aktif dan sinyal cukup, lalu coba lagi.'}
        </p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={locate}>
          Coba lagi
        </Button>
      </div>
    );
  }

  return (
    <p
      role="status"
      className={cn('inline-flex items-center gap-1.5 text-sm font-medium tabular', className)}
    >
      {state.kind === 'locating' && (
        <>
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
          Mencari lokasi…
        </>
      )}
      {state.kind === 'fixed' && (
        <>
          <MapPin className="size-4 fill-current text-ontime" aria-hidden />
          Lokasi ±{state.fix.accuracyM} m
        </>
      )}
      {state.kind === 'failed' && (
        <>
          <MapPinOff className="size-4 text-muted-foreground" aria-hidden />
          <span className="text-muted-foreground">Lokasi tidak dibagikan</span>
        </>
      )}
    </p>
  );
}
