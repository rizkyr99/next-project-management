import { avatars } from '@/features/account/avatar';
import { imageResponse } from '@/lib/stored-image';

export const dynamic = 'force-dynamic';

/**
 * I11: a profile photo. Shown wherever the person appears (boards, comments,
 * share links), so there's no sign-in check; the URL has a random ID, and
 * only images whose bytes were checked on upload are stored here.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ userId: string; file: string }> }) {
  const { userId, file } = await params;
  return imageResponse(avatars, userId, file);
}
