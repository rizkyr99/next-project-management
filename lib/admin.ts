import 'server-only';
import { getSession } from '@/lib/auth-session';
import { AuthzError, requireSession } from '@/lib/authz';
import { notFound, redirect } from 'next/navigation';

/**
 * Parses the comma/whitespace-separated `ADMIN_EMAILS` allowlist into a
 * normalized lowercased Set. Empty or unset means no one has admin access.
 */
export function parseAdminEmails(raw: string | undefined = process.env.ADMIN_EMAILS): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(/[,\s]+/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * True only when the user has a verified email address listed in `ADMIN_EMAILS`.
 * Fails closed when `ADMIN_EMAILS` is unset or empty.
 */
export function isAdminUser(
  user: { email?: string | null; emailVerified?: boolean | null } | null | undefined,
  raw: string | undefined = process.env.ADMIN_EMAILS,
): boolean {
  if (!user?.email || !user.emailVerified) return false;
  const allowlist = parseAdminEmails(raw);
  if (allowlist.size === 0) return false;
  return allowlist.has(user.email.trim().toLowerCase());
}

/**
 * Server-component gate for `/admin` pages.
 * Unauthenticated visitors go to `/login`; authenticated non-admins get `404`
 * so the console never advertises its existence.
 */
export async function requireAdminPage() {
  const session = await getSession();
  if (!session?.user) {
    redirect('/login?callbackURL=/admin');
  }
  if (!isAdminUser(session.user)) {
    notFound();
  }
  return session;
}

/**
 * Server-action gate for `/admin` mutations. Throws `UnauthenticatedError`
 * when not signed in, and `AuthzError` (surfaced as "Not found.") for everyone
 * outside `ADMIN_EMAILS`.
 */
export async function requireAdminAction() {
  const session = await requireSession();
  if (!isAdminUser(session.user)) {
    throw new AuthzError();
  }
  return session;
}
