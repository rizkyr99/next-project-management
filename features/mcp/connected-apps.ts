import 'server-only';
import { and, desc, eq, gt, like, or, sql } from 'drizzle-orm';
import { db } from '@/db/drizzle';
import { oauthAccessToken, oauthApplication, oauthConsent } from '@/db/schema';
import { describeReturnUrl, displayAppName, parseReturnUrl, type ReturnDestination } from '@/lib/oauth-consent';

export interface ConnectedApp {
  clientId: string;
  name: string;
  /** Tells apart two apps with the same name. */
  destination: ReturnDestination | null;
  connectedAt: Date;
  lastActiveAt: Date;
}

/** Apps that can still use Tide as this user, the most recently active first. */
export async function getConnectedApps(userId: string): Promise<ConnectedApp[]> {
  const now = new Date();
  // An app gets a new token every hour it's in use, and keeps the old ones.
  const lastActiveAt = sql<Date>`max(${oauthAccessToken.createdAt})`.mapWith(oauthAccessToken.createdAt);
  const rows = await db
    .select({
      clientId: oauthApplication.clientId,
      name: oauthApplication.name,
      redirectUrls: oauthApplication.redirectUrls,
      firstTokenAt: sql<Date>`min(${oauthAccessToken.createdAt})`.mapWith(oauthAccessToken.createdAt),
      lastActiveAt,
      // Null for apps connected before Tide asked.
      allowedAt: sql<Date | null>`max(${oauthConsent.createdAt})`.mapWith(oauthConsent.createdAt),
    })
    .from(oauthAccessToken)
    .innerJoin(oauthApplication, eq(oauthApplication.clientId, oauthAccessToken.clientId))
    .leftJoin(
      oauthConsent,
      and(eq(oauthConsent.clientId, oauthAccessToken.clientId), eq(oauthConsent.userId, oauthAccessToken.userId)),
    )
    .where(eq(oauthAccessToken.userId, userId))
    .groupBy(oauthApplication.clientId, oauthApplication.name, oauthApplication.redirectUrls)
    .having(
      and(
        sql`bool_and(coalesce(${oauthConsent.consentGiven}, true))`,
        // Without offline_access an app never receives its refresh token.
        sql`bool_or(${or(
          gt(oauthAccessToken.accessTokenExpiresAt, now),
          and(gt(oauthAccessToken.refreshTokenExpiresAt, now), like(oauthAccessToken.scopes, '%offline_access%')),
        )})`,
      ),
    )
    .orderBy(desc(lastActiveAt));

  return rows.map((row) => {
    const returnUrl = parseReturnUrl(row.redirectUrls.split(',')[0]);
    return {
      clientId: row.clientId,
      name: displayAppName(row.name),
      destination: returnUrl && describeReturnUrl(returnUrl),
      connectedAt: row.allowedAt ?? row.firstTokenAt,
      lastActiveAt: row.lastActiveAt,
    };
  });
}

/**
 * Takes away an app's access. Deleting its tokens isn't enough alone: an app
 * renewing at that moment would get a new one just after. The refusal stays
 * behind, and authenticateMcpRequest checks it on every call, until the
 * person allows the app again.
 */
export async function disconnectConnectedApp(userId: string, clientId: string): Promise<void> {
  const [token] = await db
    .select({ id: oauthAccessToken.id })
    .from(oauthAccessToken)
    .where(and(eq(oauthAccessToken.userId, userId), eq(oauthAccessToken.clientId, clientId)))
    .limit(1);
  if (!token) return;

  await db.batch([
    db.delete(oauthConsent).where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, clientId))),
    db.insert(oauthConsent).values({
      id: crypto.randomUUID(),
      clientId,
      userId,
      scopes: '',
      consentGiven: false,
    }),
    db
      .delete(oauthAccessToken)
      .where(and(eq(oauthAccessToken.userId, userId), eq(oauthAccessToken.clientId, clientId))),
  ]);
}
