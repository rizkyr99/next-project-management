import { db } from '@/db/drizzle';
import { notification } from '@/db/schema';
import { auth } from '@/lib/auth';
import { and, desc, eq, gt } from 'drizzle-orm';
import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';

/**
 * Notifications for the signed-in user, polled by the header's bell.
 *
 * Without `after`, the latest 20. With `after` (the `cursor` of the previous
 * answer), only newer ones. The client merges by id, so an overlap repeats
 * nothing.
 */
export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return new Response('Unauthorized', { status: 401 });
  }
  const userId = session.user.id;

  const afterParam = new URL(request.url).searchParams.get('after');
  const after = afterParam ? new Date(afterParam) : null;
  if (after && Number.isNaN(after.getTime())) {
    return new Response('Invalid request', { status: 400 });
  }

  // Taken before the query, so a notification written during it is picked up next time.
  const cursor = new Date();
  const rows = after
    ? await db
        .select()
        .from(notification)
        .where(and(eq(notification.userId, userId), gt(notification.createdAt, after)))
        .orderBy(desc(notification.createdAt))
        .limit(50)
    : await db
        .select()
        .from(notification)
        .where(eq(notification.userId, userId))
        .orderBy(desc(notification.createdAt))
        .limit(20);

  return Response.json(
    { cursor: cursor.toISOString(), data: rows },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
