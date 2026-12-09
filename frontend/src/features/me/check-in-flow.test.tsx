import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { json, serveSignedIn, renderAt } from '@/test/harness';
import { record, today } from '@/test/fixtures';

function stubDevices() {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn(() => Promise.reject(new DOMException('denied', 'NotAllowedError'))),
    },
  });
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: (success: PositionCallback) =>
        success({
          coords: { latitude: -6.2, longitude: 106.8, accuracy: 12 },
        } as GeolocationPosition),
    },
  });
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 800, height: 600, close() {} })),
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage() {},
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback: BlobCallback) =>
    callback(new Blob(['jpeg'], { type: 'image/jpeg' })),
  );
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL() {} }),
  );
}

async function takePhoto() {
  fireEvent.click(await screen.findByRole('button', { name: 'Absen masuk' }));
  const picker = await screen.findByLabelText('Ambil atau pilih foto');
  fireEvent.change(picker, {
    target: { files: [new File(['raw'], 'me.jpg', { type: 'image/jpeg' })] },
  });
  return screen.findByRole('button', { name: 'Kirim absen masuk' });
}

describe('check-in flow', () => {
  beforeEach(stubDevices);
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'mediaDevices');
    Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('posts the photo with location and switches to the checked-in card', async () => {
    let checkedIn = false;
    let sent: FormData | null = null;
    serveSignedIn('EMPLOYEE', (url, init) => {
      if (url.endsWith('/attendance/me/today')) {
        return json(200, checkedIn ? today({ state: 'CHECKED_IN', record: record() }) : today());
      }
      if (url.endsWith('/attendance/me/check-in')) {
        sent = init?.body as FormData;
        checkedIn = true;
        return json(201, record());
      }
      return undefined;
    });
    renderAt('/absen');

    const confirm = await takePhoto();
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);

    expect(await screen.findByRole('button', { name: 'Absen pulang' })).toBeInTheDocument();
    expect(screen.getByText('Masuk 08.05')).toBeInTheDocument();
    expect(sent).toBeInstanceOf(FormData);
    const form = sent as unknown as FormData;
    expect(form.get('photo')).toBeInstanceOf(Blob);
    expect(form.get('lat')).toBe('-6.2');
    expect(form.get('lng')).toBe('106.8');
    expect(form.get('accuracyM')).toBe('12');
  });

  it('refreshes today instead of showing an error when already checked in', async () => {
    let todayCalls = 0;
    serveSignedIn('EMPLOYEE', (url) => {
      if (url.endsWith('/attendance/me/today')) {
        todayCalls += 1;
        return json(
          200,
          todayCalls === 1 ? today() : today({ state: 'CHECKED_IN', record: record() }),
        );
      }
      if (url.endsWith('/attendance/me/check-in')) {
        return json(409, {
          statusCode: 409,
          code: 'ALREADY_CHECKED_IN',
          message: 'Already checked in today',
        });
      }
      return undefined;
    });
    renderAt('/absen');

    const confirm = await takePhoto();
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);

    expect(await screen.findByRole('button', { name: 'Absen pulang' })).toBeInTheDocument();
    expect(screen.queryByText('Already checked in today')).not.toBeInTheDocument();
  });

  it('disables the confirm button while sending', async () => {
    serveSignedIn('EMPLOYEE', (url) => {
      if (url.endsWith('/attendance/me/today')) return json(200, today());
      if (url.endsWith('/attendance/me/check-in')) return new Promise<Response>(() => {});
      return undefined;
    });
    renderAt('/absen');

    const confirm = await takePhoto();
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    await waitFor(() => expect(confirm).toBeDisabled());
  });

  it('takes focus into the capture screen and gives it back on close', async () => {
    serveSignedIn('EMPLOYEE', (url) =>
      url.endsWith('/attendance/me/today') ? json(200, today()) : undefined,
    );
    renderAt('/absen');
    const opener = await screen.findByRole('button', { name: 'Absen masuk' });
    opener.focus();
    fireEvent.click(opener);

    const dialog = await screen.findByRole('dialog', { name: 'Absen masuk' });
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
    // The tab bar behind the full-screen camera is out of reach while it is open.
    expect(screen.queryByRole('link', { name: /Riwayat/ })).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Absen masuk' })).toHaveFocus());
  });
});
