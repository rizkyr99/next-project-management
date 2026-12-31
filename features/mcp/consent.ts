import 'server-only';
import { and, eq, exists, gt, sql } from 'drizzle-orm';
import { generateRandomString } from 'better-auth/crypto';
import { db } from '@/db/drizzle';
import { oauthApplication, oauthConsent, verification } from '@/db/schema';
import {
  buildReturnUrl,
  describeReturnUrl,
  displayAppName,
  parseReturnUrl,
  parseStoredAuthRequest,
  restartPath,
  type ReturnDestination,
  type StoredAuthRequest,
} from '@/lib/oauth-consent';

/** How long the app has to pick up its token once allowed. */
const CODE_TTL_MS = 10 * 60 * 1000;

interface PendingRequest {
  id: string;
  request: StoredAuthRequest;
  appName: string;
  destination: ReturnDestination;
}

/**
 * A request that is still waiting for this user's answer. Everything else
 * (expired, already answered, someone else's, an unsafe return address) is
 * null: the page says the same for all of them.
 */
async function findPending(consentCode: string, userId: string): Promise<PendingRequest | null> {
  if (!consentCode) return null;
  const [row] = await db
    .select({ id: verification.id, value: verification.value })
    .from(verification)
    .where(and(eq(verification.identifier, consentCode), gt(verification.expiresAt, new Date())))
    .limit(1);
  const request = row ? parseStoredAuthRequest(row.value) : null;
  if (!row || !request?.requireConsent || request.userId !== userId) return null;

  const returnUrl = parseReturnUrl(request.redirectURI);
  if (!returnUrl) return null;

  const [app] = await db
    .select({ name: oauthApplication.name, disabled: oauthApplication.disabled })
    .from(oauthApplication)
    .where(eq(oauthApplication.clientId, request.clientId))
    .limit(1);
  if (!app || app.disabled) return null;

  return {
    id: row.id,
    request,
    appName: displayAppName(app.name),
    destination: describeReturnUrl(returnUrl),
  };
}

/**
 * First in every transaction that changes an app's consent: Allow and
 * Disconnect at the same moment then happen one after the other, and the
 * later one sees what the earlier one wrote.
 */
export function lockConsent(userId: string, clientId: string) {
  return db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`consent:${userId}:${clientId}`}, 0))`);
}

export async function getConsentRequest(consentCode: string, userId: string) {
  const pending = await findPending(consentCode, userId);
  if (!pending) return null;
  return {
    appName: pending.appName,
    destination: pending.destination,
    restartPath: restartPath(pending.request),
  };
}

/**
 * Records the answer and returns the address to send the browser to, or null
 * when there is nothing left to answer. Each request can be answered once.
 */
export async function answerConsentRequest(
  consentCode: string,
  userId: string,
  allow: boolean,
): Promise<string | null> {
  const pending = await findPending(consentCode, userId);
  if (!pending) return null;
  // Still under the same code, so of two answers at once only one counts.
  const unanswered = and(eq(verification.id, pending.id), eq(verification.identifier, consentCode));

  if (!allow) {
    const removed = await db.delete(verification).where(unanswered).returning({ id: verification.id });
    if (removed.length === 0) return null;
    return buildReturnUrl(pending.request, {
      error: 'access_denied',
      description: 'The user did not allow access',
    });
  }

  // A new code: the old one was in our page's address.
  const code = generateRandomString(32, 'a-z', 'A-Z', '0-9');
  const won = and(eq(verification.id, pending.id), eq(verification.identifier, code));
  const { clientId } = pending.request;
  // One transaction, so a failed record leaves the request open to try again.
  // Only the answer that set the new code finds it, and records the consent.
  const [, updated] = await db.batch([
    lockConsent(userId, clientId),
    db
      .update(verification)
      .set({
        identifier: code,
        value: JSON.stringify({ ...pending.request, requireConsent: false }),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      })
      .where(unanswered)
      .returning({ id: verification.id }),
    // Replaces an earlier answer, such as a disconnect (connected-apps.ts).
    db
      .delete(oauthConsent)
      .where(
        and(
          eq(oauthConsent.userId, userId),
          eq(oauthConsent.clientId, clientId),
          exists(db.select({ id: verification.id }).from(verification).where(won)),
        ),
      ),
    db.insert(oauthConsent).select(
      db
        .select({
          id: sql`${crypto.randomUUID()}`.as('id'),
          clientId: sql`${clientId}`.as('client_id'),
          userId: sql`${userId}`.as('user_id'),
          scopes: sql`${pending.request.scope.join(' ')}`.as('scopes'),
          createdAt: sql`now()`.as('created_at'),
          updatedAt: sql`now()`.as('updated_at'),
          consentGiven: sql`true`.as('consent_given'),
        })
        .from(verification)
        .where(won),
    ),
  ]);
  if (updated.length === 0) return null;

  return buildReturnUrl(pending.request, { code });
}
