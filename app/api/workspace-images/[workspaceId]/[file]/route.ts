import { workspaceImages } from '@/features/workspaces/workspace-image';
import { imageResponse } from '@/lib/stored-image';

export const dynamic = 'force-dynamic';

/**
 * A workspace's image. Invites and share links show it to people without an
 * account, so there's no sign-in check; the URL has a random ID.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ workspaceId: string; file: string }> }) {
  const { workspaceId, file } = await params;
  return imageResponse(workspaceImages, workspaceId, file);
}
