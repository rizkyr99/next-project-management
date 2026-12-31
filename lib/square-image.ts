import { IMAGE_SIZE } from './image-paths';

/**
 * A square copy of an image, IMAGE_SIZE wide, as WebP (or JPEG where WebP
 * can't be made). Runs in the browser.
 *
 * - `cover` cuts it to a centred square (photos).
 * - `contain` keeps all of it, on white (logos: a wide one isn't cut off, and
 *   a dark one with a transparent background still shows in dark mode).
 */
export async function squareImage(file: File, fit: 'cover' | 'contain'): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = IMAGE_SIZE;
  canvas.height = IMAGE_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No canvas');
  if (fit === 'contain') {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, IMAGE_SIZE, IMAGE_SIZE);
  }
  const side = fit === 'cover' ? Math.min(bitmap.width, bitmap.height) : Math.max(bitmap.width, bitmap.height);
  const scale = IMAGE_SIZE / side;
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, (IMAGE_SIZE - width) / 2, (IMAGE_SIZE - height) / 2, width, height);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
  const webp = await encode('image/webp');
  if (webp?.type === 'image/webp') return webp;
  const jpeg = await encode('image/jpeg');
  if (!jpeg) throw new Error('Could not encode');
  return jpeg;
}
