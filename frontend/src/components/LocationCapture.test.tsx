import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocationCapture } from './LocationCapture';

type Outcome =
  { coords: { latitude: number; longitude: number; accuracy: number } } | { code: number };

function stubGeolocation(outcome: Outcome) {
  const getCurrentPosition = vi.fn(
    (
      success: PositionCallback,
      failure?: PositionErrorCallback | null,
      _options?: PositionOptions,
    ) => {
      if ('coords' in outcome) success(outcome as unknown as GeolocationPosition);
      else
        failure?.({
          code: outcome.code,
          message: 'x',
          PERMISSION_DENIED: 1,
        } as GeolocationPositionError);
    },
  );
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  });
  return getCurrentPosition;
}

describe('LocationCapture', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('reports the fix with high accuracy and a 10 s timeout', async () => {
    const get = stubGeolocation({ coords: { latitude: -6.2, longitude: 106.8, accuracy: 14.6 } });
    const onResult = vi.fn();
    render(<LocationCapture required onResult={onResult} />);
    await waitFor(() =>
      expect(onResult).toHaveBeenCalledWith({ lat: -6.2, lng: 106.8, accuracyM: 15 }),
    );
    expect(get.mock.calls[0][2]).toMatchObject({ enableHighAccuracy: true, timeout: 10_000 });
    expect(screen.getByText('Lokasi ±15 m')).toBeInTheDocument();
  });

  it('blocks when location is required and denied', async () => {
    stubGeolocation({ code: 1 });
    const onResult = vi.fn();
    render(<LocationCapture required onResult={onResult} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Lokasi wajib untuk akunmu');
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeInTheDocument();
    expect(onResult).not.toHaveBeenCalledWith(null);
  });

  it('carries on without location when it is optional', async () => {
    stubGeolocation({ code: 1 });
    const onResult = vi.fn();
    render(<LocationCapture required={false} onResult={onResult} />);
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(null));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
