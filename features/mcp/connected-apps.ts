import 'server-only';
import { and, desc, eq, gt, or, sql } from 'drizzle-orm';
import { db } from '@/db/drizzle';
import { oauthAccessToken, oauthApplication, oauthConsent } from '@/db/schema';
import { describeReturnUrl, displayAppName, parseReturnUrl, type ReturnDestination } from '@/lib/oauth-consent';
import { lockConsent } from './consent';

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
        // Whatever its scopes: Better Auth's /mcp/get-session gives an app its
        // refresh token even without offline_access, and renewing works too.
        sql`bool_or(${or(
          gt(oauthAccessToken.accessTokenExpiresAt, now),
          gt(oauthAccessToken.refreshTokenExpiresAt, now),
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
  const [tokens, consents] = await db.batch([
    db
      .select({ id: oauthAccessToken.id })
      .from(oauthAccessToken)
      .where(and(eq(oauthAccessToken.userId, userId), eq(oauthAccessToken.clientId, clientId)))
      .limit(1),
    // Allowed, but the app hasn't picked up its token yet.
    db
      .select({ id: oauthConsent.id })
      .from(oauthConsent)
      .where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, clientId)))
      .limit(1),
  ]);
  if (tokens.length === 0 && consents.length === 0) return;

  await db.batch([
    lockConsent(userId, clientId),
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
