export const MAX_EDGE = 1280;
export const JPEG_QUALITY = 0.75;

/** Scales a source so its longest edge fits `maxEdge` (never up) and encodes it as JPEG. */
export function drawToJpeg(
  source: CanvasImageSource,
  width: number,
  height: number,
  maxEdge = MAX_EDGE,
  quality = JPEG_QUALITY,
): Promise<Blob> {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('Canvas is not available'));
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode the photo'))),
      'image/jpeg',
      quality,
    ),
  );
}

/** Shrinks a photo for upload: phone cameras produce 3–12 MB files; this keeps ~150 KB. */
export async function compressImage(
  file: Blob,
  maxEdge = MAX_EDGE,
  quality = JPEG_QUALITY,
): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    return await drawToJpeg(bitmap, bitmap.width, bitmap.height, maxEdge, quality);
  } finally {
    bitmap.close();
  }
}
