/**
 * Shrink a photo in the browser before it is uploaded.
 *
 * A modern phone camera produces a 4–6 MB JPEG. On a prepaid bundle that is
 * real money and, on a weak signal, a minute of staring at a spinner — for a
 * photo of a pothole that nobody will ever view larger than a phone screen.
 *
 * Canvas only, no dependencies. If anything at all goes wrong (an unusual
 * format, a browser without canvas, an image too big to decode) the original
 * file is returned, because a slow upload beats a lost report.
 */

/** Longest edge, in pixels, of an uploaded photo. */
const MAX_EDGE = 1600;
/** JPEG quality. 0.72 keeps a pothole legible at roughly a tenth of the size. */
const QUALITY = 0.72;
/** Below this there is nothing worth saving. */
const SKIP_BELOW_BYTES = 400 * 1024;

export interface CompressionResult {
  file: File;
  originalBytes: number;
  bytes: number;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image'));
    };
    img.src = url;
  });
}

function canvasToFile(canvas: HTMLCanvasElement, name: string): Promise<File | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        const base = name.replace(/\.[^.]+$/, '');
        resolve(new File([blob], `${base}.jpg`, { type: 'image/jpeg' }));
      },
      'image/jpeg',
      QUALITY,
    );
  });
}

export async function compressImage(file: File): Promise<CompressionResult> {
  const originalBytes = file.size;
  const unchanged: CompressionResult = { file, originalBytes, bytes: originalBytes };

  if (!file.type.startsWith('image/')) return unchanged;
  if (file.type === 'image/gif') return unchanged; // would lose the animation
  if (originalBytes < SKIP_BELOW_BYTES) return unchanged;
  if (typeof document === 'undefined') return unchanged;

  try {
    const img = await loadImage(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return unchanged;
    ctx.drawImage(img, 0, 0, width, height);

    const compressed = await canvasToFile(canvas, file.name);
    if (!compressed || compressed.size >= originalBytes) return unchanged;

    return { file: compressed, originalBytes, bytes: compressed.size };
  } catch (err) {
    console.warn('Photo compression failed, uploading the original:', err);
    return unchanged;
  }
}

/** "4.2 MB" / "380 KB" */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
