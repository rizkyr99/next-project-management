import 'server-only';
import { after } from 'next/server';
import { IMAGE_MAX_BYTES, imageExt, type ImagePaths } from '@/lib/image-paths';
import { deleteFile, readFileStream, saveFile, storageAvailable } from '@/lib/storage';
import { sniffImageType } from '@/lib/uploads';

/** Where one owner's image is kept: its folder, and the column that points at it. */
export interface ImageSlot {
  paths: ImagePaths;
  ownerId: string;
  /** How messages call it. */
  noun: 'photo' | 'image';
  read: () => Promise<string | null>;
  /**
   * Points the column at `next` only if it's still `previous`, so two changes
   * at once (two tabs) can't both "replace" the same image and leave one file
   * orphaned. True when this write took effect.
   */
  swap: (previous: string | null, next: string | null) => Promise<boolean>;
}

const changed = (noun: string) =>
  `${noun === 'photo' ? 'Your photo' : 'The image'} was changed somewhere else just now. Reload the page and try again.`;

/** Deletes a file nothing points at any more, after the response; a failure is only logged. */
export function deleteImageLater(key: string | null) {
  if (!key) return;
  after(() => deleteFile(key).catch((error) => console.error('[image] delete failed:', error)));
}

/** Stores the form's `photo` (already squared and shrunk in the browser) and points the slot at it. */
export async function replaceImage(
  slot: ImageSlot,
  form: FormData,
): Promise<{ image: string; error?: undefined } | { error: string }> {
  const { paths, ownerId, noun } = slot;
  if (!storageAvailable()) return { error: `${noun === 'photo' ? 'Photo' : 'Image'} uploads aren’t set up yet.` };

  const file = form.get('photo');
  if (!(file instanceof File) || file.size === 0) return { error: `Choose ${noun === 'photo' ? 'a photo' : 'an image'} first.` };
  if (file.size > IMAGE_MAX_BYTES) return { error: `That ${noun} is too big. Try another one.` };
  const bytes = await file.arrayBuffer();
  const type = sniffImageType(new Uint8Array(bytes.slice(0, 16)));
  const ext = type && imageExt(type);
  if (!type || !ext) return { error: 'Use a PNG, JPEG, GIF or WebP image.' };

  const name = `${crypto.randomUUID()}.${ext}`;
  const image = paths.url(ownerId, name);
  const key = paths.ownKey(image, ownerId);
  if (!key) throw new Error('Invalid image owner');
  await saveFile(key, bytes, type);
  let swapped = false;
  try {
    const previous = await slot.read();
    swapped = await slot.swap(previous, image);
    if (swapped) deleteImageLater(paths.ownKey(previous, ownerId));
  } finally {
    // Not saved (an error, or another change won): don't keep the file.
    if (!swapped) deleteImageLater(key);
  }
  return swapped ? { image } : { error: changed(noun) };
}

/** Clears the slot and deletes its file. */
export async function clearImage(slot: ImageSlot): Promise<{ success: true; error?: undefined } | { error: string }> {
  const previous = await slot.read();
  if (previous === null) return { success: true };
  if (!(await slot.swap(previous, null))) return { error: changed(slot.noun) };
  deleteImageLater(slot.paths.ownKey(previous, slot.ownerId));
  return { success: true };
}

/** Serves an owner's image file, or a 404. */
export async function imageResponse(paths: ImagePaths, ownerId: string, file: string): Promise<Response> {
  const found = paths.parse(ownerId, file);
  const stream = found ? await readFileStream(found.key) : null;
  if (!found || !stream) return new Response('Not found', { status: 404 });
  return new Response(stream, {
    headers: {
      'Content-Type': found.contentType,
      // A new image gets a new URL, so this one never changes.
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
