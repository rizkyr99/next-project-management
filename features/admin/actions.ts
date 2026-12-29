'use server';

import { db } from '@/db/drizzle';
import { adminAuditLog, session as sessionTable, user, workspace } from '@/db/schema';
import { requireAdminAction } from '@/lib/admin';
import { runAction, type ActionResult } from '@/lib/authz';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import type { z } from 'zod';
import {
  clearPlanOverrideSchema,
  endTrialSchema,
  extendTrialSchema,
  parseOverrideExpiry,
  revokeUserSessionsSchema,
  setPlanOverrideSchema,
  verifyUserEmailSchema,
} from './schema';

function revalidateAdminAndWorkspace(slug?: string | null) {
  revalidatePath('/admin', 'layout');
  revalidatePath('/settings/billing');
  if (slug) {
    revalidatePath(`/workspaces/${slug}`, 'layout');
  }
}

export async function setWorkspacePlanOverride(
  input: z.input<typeof setPlanOverrideSchema>,
): Promise<ActionResult> {
  return runAction('Could not update plan override.', async () => {
    const admin = await requireAdminAction();
    const parsed = setPlanOverrideSchema.parse(input);
    const expiresAt = parseOverrideExpiry(parsed.expiresAt);

    const [ws] = await db
      .select({
        id: workspace.id,
        slug: workspace.slug,
        name: workspace.name,
        planOverride: workspace.planOverride,
        planOverrideEndsAt: workspace.planOverrideEndsAt,
      })
      .from(workspace)
      .where(eq(workspace.id, parsed.workspaceId))
      .limit(1);

    if (!ws) return { error: 'Workspace not found.' };

    await db.batch([
      db
        .update(workspace)
        .set({
          planOverride: parsed.plan,
          planOverrideEndsAt: expiresAt,
          planOverrideNote: parsed.note,
          updatedAt: new Date(),
        })
        .where(eq(workspace.id, ws.id)),
      db.insert(adminAuditLog).values({
        actorId: admin.user.id,
        actorEmail: admin.user.email,
        action: 'workspace.plan_override_set',
        targetType: 'workspace',
        targetId: ws.id,
        targetLabel: `${ws.name} (${ws.slug})`,
        reason: parsed.note,
        metadata: {
          plan: parsed.plan,
          expiresAt: expiresAt?.toISOString() ?? null,
          previousPlan: ws.planOverride ?? null,
          previousExpiresAt: ws.planOverrideEndsAt?.toISOString() ?? null,
        },
      }),
    ]);

    revalidateAdminAndWorkspace(ws.slug);
    return { success: true };
  });
}

export async function clearWorkspacePlanOverride(
  input: z.input<typeof clearPlanOverrideSchema>,
): Promise<ActionResult> {
  return runAction('Could not clear plan override.', async () => {
    const admin = await requireAdminAction();
    const parsed = clearPlanOverrideSchema.parse(input);

    const [ws] = await db
      .select({
        id: workspace.id,
        slug: workspace.slug,
        name: workspace.name,
        planOverride: workspace.planOverride,
        planOverrideEndsAt: workspace.planOverrideEndsAt,
      })
      .from(workspace)
      .where(eq(workspace.id, parsed.workspaceId))
      .limit(1);

    if (!ws) return { error: 'Workspace not found.' };
    if (!ws.planOverride) return { error: 'This workspace has no plan override.' };

    await db.batch([
      db
        .update(workspace)
        .set({
          planOverride: null,
          planOverrideEndsAt: null,
          planOverrideNote: null,
          updatedAt: new Date(),
        })
        .where(eq(workspace.id, ws.id)),
      db.insert(adminAuditLog).values({
        actorId: admin.user.id,
        actorEmail: admin.user.email,
        action: 'workspace.plan_override_cleared',
        targetType: 'workspace',
        targetId: ws.id,
        targetLabel: `${ws.name} (${ws.slug})`,
        reason: parsed.reason,
        metadata: {
          previousPlan: ws.planOverride,
          previousExpiresAt: ws.planOverrideEndsAt?.toISOString() ?? null,
        },
      }),
    ]);

    revalidateAdminAndWorkspace(ws.slug);
    return { success: true };
  });
}

export async function extendWorkspaceTrial(
  input: z.input<typeof extendTrialSchema>,
): Promise<ActionResult<{ trialEndsAt: string }>> {
  return runAction('Could not extend trial.', async () => {
    const admin = await requireAdminAction();
    const parsed = extendTrialSchema.parse(input);

    const [ws] = await db
      .select({
        id: workspace.id,
        slug: workspace.slug,
        name: workspace.name,
        trialEndsAt: workspace.trialEndsAt,
      })
      .from(workspace)
      .where(eq(workspace.id, parsed.workspaceId))
      .limit(1);

    if (!ws) return { error: 'Workspace not found.' };

    const now = new Date();
    const base = ws.trialEndsAt && ws.trialEndsAt > now ? ws.trialEndsAt : now;
    const nextEnd = new Date(base.getTime() + parsed.days * 24 * 60 * 60 * 1000);

    await db.batch([
      db
        .update(workspace)
        .set({
          trialEndsAt: nextEnd,
          trialReminderSentAt: null,
          trialEndedSentAt: null,
          updatedAt: now,
        })
        .where(eq(workspace.id, ws.id)),
      db.insert(adminAuditLog).values({
        actorId: admin.user.id,
        actorEmail: admin.user.email,
        action: 'workspace.trial_extended',
        targetType: 'workspace',
        targetId: ws.id,
        targetLabel: `${ws.name} (${ws.slug})`,
        reason: parsed.reason,
        metadata: {
          daysAdded: parsed.days,
          previousTrialEndsAt: ws.trialEndsAt?.toISOString() ?? null,
          trialEndsAt: nextEnd.toISOString(),
        },
      }),
    ]);

    revalidateAdminAndWorkspace(ws.slug);
    return { trialEndsAt: nextEnd.toISOString() };
  });
}

export async function endWorkspaceTrial(
  input: z.input<typeof endTrialSchema>,
): Promise<ActionResult> {
  return runAction('Could not end trial.', async () => {
    const admin = await requireAdminAction();
    const parsed = endTrialSchema.parse(input);

    const [ws] = await db
      .select({
        id: workspace.id,
        slug: workspace.slug,
        name: workspace.name,
        trialEndsAt: workspace.trialEndsAt,
      })
      .from(workspace)
      .where(eq(workspace.id, parsed.workspaceId))
      .limit(1);

    if (!ws) return { error: 'Workspace not found.' };

    const now = new Date();
    if (!ws.trialEndsAt || ws.trialEndsAt <= now) {
      return { error: 'This workspace is not on an active trial.' };
    }

    await db.batch([
      db
        .update(workspace)
        .set({
          trialEndsAt: now,
          trialEndedSentAt: now,
          updatedAt: now,
        })
        .where(eq(workspace.id, ws.id)),
      db.insert(adminAuditLog).values({
        actorId: admin.user.id,
        actorEmail: admin.user.email,
        action: 'workspace.trial_ended',
        targetType: 'workspace',
        targetId: ws.id,
        targetLabel: `${ws.name} (${ws.slug})`,
        reason: parsed.reason,
        metadata: {
          previousTrialEndsAt: ws.trialEndsAt.toISOString(),
        },
      }),
    ]);

    revalidateAdminAndWorkspace(ws.slug);
    return { success: true };
  });
}

export async function verifyUserEmail(
  input: z.input<typeof verifyUserEmailSchema>,
): Promise<ActionResult> {
  return runAction('Could not verify user email.', async () => {
    const admin = await requireAdminAction();
    const parsed = verifyUserEmailSchema.parse(input);

    const [target] = await db
      .select({ id: user.id, email: user.email, name: user.name, emailVerified: user.emailVerified })
      .from(user)
      .where(eq(user.id, parsed.userId))
      .limit(1);

    if (!target) return { error: 'User not found.' };
    if (target.emailVerified) return { error: 'This user’s email is already verified.' };

    await db.batch([
      db
        .update(user)
        .set({ emailVerified: true, updatedAt: new Date() })
        .where(eq(user.id, target.id)),
      db.insert(adminAuditLog).values({
        actorId: admin.user.id,
        actorEmail: admin.user.email,
        action: 'user.email_verified',
        targetType: 'user',
        targetId: target.id,
        targetLabel: target.email,
        reason: parsed.reason,
      }),
    ]);

    revalidatePath('/admin', 'layout');
    return { success: true };
  });
}

export async function revokeUserSessions(
  input: z.input<typeof revokeUserSessionsSchema>,
): Promise<ActionResult> {
  return runAction('Could not revoke sessions.', async () => {
    const admin = await requireAdminAction();
    const parsed = revokeUserSessionsSchema.parse(input);

    if (parsed.userId === admin.user.id) {
      return { error: 'You cannot revoke your own active sessions from here.' };
    }

    const [target] = await db
      .select({ id: user.id, email: user.email, name: user.name })
      .from(user)
      .where(eq(user.id, parsed.userId))
      .limit(1);

    if (!target) return { error: 'User not found.' };

    await db.batch([
      db.delete(sessionTable).where(eq(sessionTable.userId, target.id)),
      db.insert(adminAuditLog).values({
        actorId: admin.user.id,
        actorEmail: admin.user.email,
        action: 'user.sessions_revoked',
        targetType: 'user',
        targetId: target.id,
        targetLabel: target.email,
        reason: parsed.reason,
      }),
    ]);

    revalidatePath('/admin', 'layout');
    return { success: true };
  });
}
