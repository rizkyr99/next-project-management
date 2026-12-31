'use server';

import { requireSession, runAction } from '@/lib/authz';

import { db } from '@/db/drizzle';
import { account, member, subscription, user, workspace } from '@/db/schema';
import { getOwnedWorkspaces, type OwnedWorkspace } from '@/lib/account';
import { auth } from '@/lib/auth';
import { toActionError } from '@/lib/authz';
import { enforceRateLimit } from '@/lib/rate-limit';
import { polar } from '@/lib/polar';
import { and, eq, sql } from 'drizzle-orm';
import { cookies, headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { workspaceImages } from '@/features/workspaces/workspace-image';
import { deleteImageLater } from '@/lib/stored-image';
import { ownAvatarKey } from './avatar';
import { z } from 'zod';

const updateProfileSchema = z.object({
  name: z.string().min(1, 'Name is required'),
});

export async function updateProfile(values: z.infer<typeof updateProfileSchema>) {
  return runAction('Failed to update profile.', async () => {
    const session = await requireSession();

    const validated = updateProfileSchema.parse(values);

    await db
      .update(user)
      .set({ name: validated.name })
      .where(eq(user.id, session.user.id));

    revalidatePath('/', 'layout');
    return { success: true };
  });
}

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export async function changePassword(
  values: z.infer<typeof changePasswordSchema>,
) {
  return runAction('Failed to change password.', async () => {
    // Fail fast with the session-expired message before calling Better Auth.
    await requireSession();

    const validated = changePasswordSchema.parse(values);

    try {
      await auth.api.changePassword({
        headers: await headers(),
        body: {
          currentPassword: validated.currentPassword,
          newPassword: validated.newPassword,
          revokeOtherSessions: false,
        },
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to change password';
      return { error: message };
    }

    return { success: true };
  });
}

const deleteAccountSchema = z.object({
  email: z.string().trim().max(320),
  password: z.string().max(1024).optional(),
});

/** Subscriptions in these states can still bill, so they're cancelled first. */
const BILLABLE = new Set(['active', 'trialing', 'past_due', 'incomplete', 'unpaid']);

function isMissingPolarResource(error: unknown) {
  if (typeof error !== 'object' || error === null) return false;
  const e = error as { status?: number; statusCode?: number; code?: string; name?: string };
  return e.status === 404 || e.statusCode === 404 || e.name === 'ResourceNotFound' || e.code === 'resource_missing';
}

/**
 * Permanently deletes the signed-in user's account.
 *
 * 1. Re-confirms identity: the account email typed out, plus the password
 *    when the account has one (rate limited).
 * 2. Refuses while they own a workspace that has other members; those must
 *    be transferred (P2.4) or deleted first. Workspaces only they are in are
 *    deleted with the account.
 * 3. Cancels a billable Polar subscription; if that fails, nothing is deleted.
 * 4. Signs out and deletes the user. Foreign keys cascade to sessions,
 *    memberships, owned workspaces, comments, assignments and notifications.
 */
export async function deleteAccount(
  values: z.input<typeof deleteAccountSchema>,
): Promise<{ error: string; blockingWorkspaces?: OwnedWorkspace[] } | void> {
  try {
    const input = deleteAccountSchema.parse(values);
    const session = await requireSession();
    const userId = session.user.id;

    if (input.email.toLowerCase() !== session.user.email.toLowerCase()) {
      return { error: 'Type your account email exactly to confirm.' };
    }

    const [credential] = await db
      .select({ password: account.password })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
      .limit(1);
    if (credential?.password) {
      await enforceRateLimit('accountDelete', userId);
      const ctx = await auth.$context;
      const ok =
        Boolean(input.password) &&
        (await ctx.password.verify({ hash: credential.password, password: input.password! }));
      if (!ok) return { error: 'Incorrect password.' };
    }

    const blockingWorkspaces = (await getOwnedWorkspaces(userId)).filter((w) => w.otherMembers > 0);
    if (blockingWorkspaces.length > 0) {
      return {
        error: 'You own workspaces that other people use. Transfer ownership or delete them first.',
        blockingWorkspaces,
      };
    }

    const [sub] = await db
      .select({ id: subscription.polarSubscriptionId, status: subscription.status })
      .from(subscription)
      .where(eq(subscription.userId, userId))
      .limit(1);
    if (sub?.id && sub.status && BILLABLE.has(sub.status)) {
      try {
        await polar.subscriptions.revoke(sub.id);
      } catch (error) {
        // Already gone on Polar's side is fine; anything else stops here so
        // a deleted account is never left with a live subscription.
        if (!isMissingPolarResource(error)) {
          console.error('[account] subscription cancel failed:', error);
          return { error: "We couldn't cancel your subscription, so nothing was deleted. Please try again." };
        }
      }
    }

    // Deleting the user cascades to its session rows; also drop the auth
    // cookies so the browser doesn't keep sending a dead token.
    // Final check under lock: lock every workspace they own, then delete
    // only if none has another member. A member who joined since the check
    // above (their insert's foreign-key lock conflicts with ours) is seen
    // here, so a workspace someone else now uses is never cascade-deleted.
    const [owned, deleted] = await db.batch([
      db
        .select({ id: workspace.id, image: workspace.image })
        .from(workspace)
        .where(eq(workspace.userId, userId))
        .for('update'),
      db
        .delete(user)
        .where(
          and(
            eq(user.id, userId),
            sql`not exists (
              select 1 from ${member}
              join ${workspace} on ${workspace.id} = ${member.workspaceId}
              where ${workspace.userId} = ${userId} and ${member.userId} <> ${userId}
            )`,
          ),
        )
        .returning({ id: user.id, image: user.image }),
    ]);
    if (deleted.length === 0) {
      return {
        error: 'You own workspaces that other people use. Transfer ownership or delete them first.',
        blockingWorkspaces: (await getOwnedWorkspaces(userId)).filter((w) => w.otherMembers > 0),
      };
    }
    // Their uploaded profile photo (I11) goes too; a leftover file is only logged.
    // From the deleted row, not the session: a photo changed during this request counts.
    deleteImageLater(ownAvatarKey(deleted[0].image, userId));
    // So do the images of the workspaces deleted with the account.
    for (const ws of owned) deleteImageLater(workspaceImages.ownKey(ws.image, ws.id));
    const jar = await cookies();
    for (const { name } of jar.getAll()) {
      if (/^(__Secure-)?better-auth\./.test(name)) jar.delete(name);
    }
  } catch (error) {
    return toActionError(error, 'Failed to delete your account.');
  }

  redirect('/login?deleted=1');
}
