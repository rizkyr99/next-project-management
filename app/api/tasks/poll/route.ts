import { z } from 'zod';
import { projectSnapshot } from '@/features/tasks/snapshot';
import { requireProjectAccess, toErrorResponse } from '@/lib/authz';

export const dynamic = 'force-dynamic';

/**
 * The project's current snapshot, a fingerprint of everything its board, list
 * and task panel show. An open project page polls this every few seconds and
 * refreshes when the snapshot moves on (see useTaskStream).
 */
export async function GET(request: Request) {
  let projectId: string;
  try {
    const requested = z.uuid().parse(new URL(request.url).searchParams.get('projectId'));
    projectId = (await requireProjectAccess(requested, { allowGuests: true })).project.id;
  } catch (error) {
    return toErrorResponse(error);
  }

  const snapshot = await projectSnapshot(projectId);
  return Response.json({ snapshot }, { headers: { 'Cache-Control': 'no-store' } });
}
