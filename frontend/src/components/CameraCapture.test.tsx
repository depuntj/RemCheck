import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CameraCapture } from './CameraCapture';

function stubCamera(getUserMedia: () => Promise<MediaStream>) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(getUserMedia) },
  });
}

describe('CameraCapture', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'mediaDevices');
  });

  it('falls back to picking a photo when camera access is denied', async () => {
    stubCamera(() => Promise.reject(new DOMException('denied', 'NotAllowedError')));
    render(<CameraCapture onCapture={() => {}} />);
    const picker = await screen.findByLabelText('Ambil atau pilih foto');
    expect(picker).toHaveAttribute('type', 'file');
    expect(picker).toHaveAttribute('accept', 'image/*');
    expect(picker).toHaveAttribute('capture', 'user');
    expect(screen.getByText(/Akses kamera ditolak/)).toBeInTheDocument();
  });

  it('falls back when the browser has no camera API', async () => {
    render(<CameraCapture onCapture={() => {}} />);
    expect(await screen.findByLabelText('Ambil atau pilih foto')).toBeInTheDocument();
  });

  it('stops the camera when it unmounts', async () => {
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
    stubCamera(() => Promise.resolve(stream));
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();

    const { unmount } = render(<CameraCapture onCapture={() => {}} />);
    await waitFor(() => expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalled());
    expect(await screen.findByRole('button', { name: 'Ambil foto' })).toBeInTheDocument();
    unmount();
    expect(stop).toHaveBeenCalled();
  });

  it('asks for the front camera', async () => {
    stubCamera(() => Promise.reject(new DOMException('none', 'NotFoundError')));
    render(<CameraCapture onCapture={() => {}} />);
    await screen.findByLabelText('Ambil atau pilih foto');
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({ video: expect.objectContaining({ facingMode: 'user' }) }),
    );
  });
});
