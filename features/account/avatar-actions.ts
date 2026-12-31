'use server';

import { and, eq, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { db } from '@/db/drizzle';
import { user } from '@/db/schema';
import { requireSession, toActionError, type ActionResult } from '@/lib/authz';
import { enforceRateLimit } from '@/lib/rate-limit';
import { clearImage, replaceImage, type ImageSlot } from '@/lib/stored-image';
import { avatars } from './avatar';

const photoOf = (userId: string): ImageSlot => ({
  paths: avatars,
  ownerId: userId,
  noun: 'photo',
  read: async () => {
    const [row] = await db.select({ image: user.image }).from(user).where(eq(user.id, userId)).limit(1);
    return row?.image ?? null;
  },
  swap: async (previous, next) => {
    const updated = await db
      .update(user)
      .set({ image: next })
      .where(and(eq(user.id, userId), previous === null ? isNull(user.image) : eq(user.image, previous)))
      .returning({ id: user.id });
    return updated.length > 0;
  },
});

/** I11: set your profile photo (already cropped and shrunk in the browser). */
export async function uploadAvatar(form: FormData): Promise<ActionResult<{ image: string }>> {
  try {
    const session = await requireSession();
    await enforceRateLimit('uploads', session.user.id);
    const result = await replaceImage(photoOf(session.user.id), form);
    if (result.error === undefined) revalidatePath('/', 'layout');
    return result;
  } catch (error) {
    return toActionError(error, 'Could not save your photo.');
  }
}

/** Back to initials. A Google photo can be removed too. */
export async function removeAvatar(): Promise<ActionResult> {
  try {
    const session = await requireSession();
    const result = await clearImage(photoOf(session.user.id));
    if (result.error === undefined) revalidatePath('/', 'layout');
    return result;
  } catch (error) {
    return toActionError(error, 'Could not remove your photo.');
  }
}
