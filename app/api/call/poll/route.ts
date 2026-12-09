import { and, asc, eq, gte, lt, sql } from 'drizzle-orm';
import { db } from '@/db/drizzle';
import { callParticipant, user, webrtcSignal } from '@/db/schema';
import { callRoomSchema } from '@/features/call/schema';
import { requireProjectAccess, toErrorResponse } from '@/lib/authz';
import { staleBefore } from '@/lib/call-presence';

export const dynamic = 'force-dynamic';

/**
 * Polled by the call button. Two modes:
 * - Watching (anyone on the project page): who is in the call.
 * - In the call (`inCall=1`): also a heartbeat and the signals waiting for you.
 *
 * A poll never adds anyone to the call; only /api/call/join does, and that is
 * where the size limit is enforced. So viewing a project doesn't put you in
 * its call, and leaving sticks.
 *
 * Access is checked on every poll. Someone removed from the workspace gets a
 * 404; their heartbeat stops, so their place goes stale and is cleared.
 */
export async function GET(request: Request) {
  let projectId: string;
  let userId: string;
  let inCall: boolean;
  try {
    const { searchParams } = new URL(request.url);
    const input = callRoomSchema.parse({ projectId: searchParams.get('projectId') });
    const ctx = await requireProjectAccess(input.projectId);
    projectId = ctx.project.id;
    userId = ctx.session.user.id;
    inCall = searchParams.get('inCall') === '1';
  } catch (error) {
    return toErrorResponse(error);
  }

  let signals: { fromUserId: string; signalType: string; payload: unknown }[] = [];

  if (inCall) {
    // Heartbeat. Never re-creates the row: if it's gone (left from another
    // tab, or timed out), the client sees itself missing and rejoins.
    await db
      .update(callParticipant)
      .set({ lastSeen: sql`now()` })
      .where(and(eq(callParticipant.projectId, projectId), eq(callParticipant.userId, userId)));

    // Taken off the queue as they're delivered, so each arrives once.
    const rows = await db
      .delete(webrtcSignal)
      .where(and(eq(webrtcSignal.projectId, projectId), eq(webrtcSignal.toUserId, userId)))
      .returning();
    rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    signals = rows.map((sig) => ({ fromUserId: sig.fromUserId, signalType: sig.type, payload: sig.payload }));

    await db
      .delete(callParticipant)
      .where(and(eq(callParticipant.projectId, projectId), lt(callParticipant.lastSeen, staleBefore)));
    await db.delete(webrtcSignal).where(lt(webrtcSignal.createdAt, sql`now() - interval '30 seconds'`));
  }

  const participants = await db
    .select({ userId: callParticipant.userId, name: user.name, image: user.image })
    .from(callParticipant)
    .innerJoin(user, eq(callParticipant.userId, user.id))
    .where(and(eq(callParticipant.projectId, projectId), gte(callParticipant.lastSeen, staleBefore)))
    .orderBy(asc(callParticipant.joinedAt));

  return Response.json({ participants, signals }, { headers: { 'Cache-Control': 'no-store' } });
}
