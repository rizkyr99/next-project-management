import 'server-only';
import { db } from '@/db/drizzle';
import { member, subscription, workspace, workspaceInvite } from '@/db/schema';
import { and, count, eq, gt, isNotNull, ne, sql } from 'drizzle-orm';
import {
  isPaidPlan,
  memberLimitMessage,
  TRIAL_DAYS,
  PLAN_DETAILS,
  PLAN_GATE_MESSAGES,
  planAllows,
  planRank,
  type PlanFeature,
  type PlanName,
} from './plans';
import { polar } from './polar';

/**
 * Plans belong to workspaces and are billed flat per workspace via Polar
 * (client guests never count toward team member limits).
 * A new workspace gets a 14-day Studio trial kept in the app (no card until
 * the owner upgrades).
 */

/** Statuses in which a paid plan's features stay on (a failed payment gets Polar's retry window). */
const PAID_STATUSES = new Set(['active', 'trialing', 'past_due']);

export interface PlanOverrideInput {
  plan: string | null;
  endsAt: Date | null;
  note?: string | null;
}

export interface PlanState {
  plan: PlanName;
  /** Paying for Pro or Studio through Polar. */
  paid: boolean;
  /** Granted by an admin override (internal workspace, partner, comp). */
  overridden: boolean;
  overrideEndsAt: Date | null;
  overrideNote: string | null;
  /** On the in-app Studio trial (and not paying or overridden). */
  onTrial: boolean;
  trialEndsAt: Date | null;
}

/**
 * Paid plan when subscribed, admin override when set & unexpired (taking the
 * higher tier if both apply), Studio while an unexpired trial lasts; otherwise Free.
 */
export function planState(
  sub: { status: string | null; plan: string | null } | null,
  trialEndsAt: Date | null,
  now = new Date(),
  override: PlanOverrideInput | null = null,
): PlanState {
  const paid = Boolean(sub?.status && PAID_STATUSES.has(sub.status) && isPaidPlan(sub.plan));
  const paidPlan = paid && isPaidPlan(sub?.plan) ? sub.plan : null;

  const overrideActive = Boolean(
    override && isPaidPlan(override.plan) && (override.endsAt === null || override.endsAt > now),
  );
  const overridePlan = overrideActive && isPaidPlan(override?.plan) ? override.plan : null;

  let plan: PlanName;
  let overridden = false;
  if (overridePlan && (!paidPlan || planRank(overridePlan) >= planRank(paidPlan))) {
    plan = overridePlan;
    overridden = true;
  } else if (paidPlan) {
    plan = paidPlan;
  } else if (trialEndsAt !== null && trialEndsAt > now) {
    plan = 'studio';
  } else {
    plan = 'free';
  }

  const onTrial = !paid && !overridden && trialEndsAt !== null && trialEndsAt > now;
  return {
    plan,
    paid,
    overridden,
    overrideEndsAt: overridden ? (override?.endsAt ?? null) : null,
    overrideNote: overridden ? (override?.note ?? null) : null,
    onTrial,
    trialEndsAt,
  };
}

export async function getWorkspaceSubscription(workspaceId: string) {
  const [sub] = await db.select().from(subscription).where(eq(subscription.workspaceId, workspaceId)).limit(1);
  return sub ?? null;
}

export async function getWorkspacePlanState(workspaceId: string): Promise<PlanState> {
  const [row] = await db
    .select({
      status: subscription.status,
      plan: subscription.plan,
      trialEndsAt: workspace.trialEndsAt,
      planOverride: workspace.planOverride,
      planOverrideEndsAt: workspace.planOverrideEndsAt,
      planOverrideNote: workspace.planOverrideNote,
    })
    .from(workspace)
    .leftJoin(subscription, eq(subscription.workspaceId, workspace.id))
    .where(eq(workspace.id, workspaceId))
    .limit(1);
  return planState(
    row ?? null,
    row?.trialEndsAt ?? null,
    new Date(),
    row ? { plan: row.planOverride ?? null, endsAt: row.planOverrideEndsAt ?? null, note: row.planOverrideNote ?? null } : null,
  );
}

export async function getWorkspacePlan(workspaceId: string): Promise<PlanName> {
  return (await getWorkspacePlanState(workspaceId)).plan;
}

/** Owners, admins and members: the people counted toward a workspace's member cap. */
export async function teamMemberCount(workspaceId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(member)
    .where(and(eq(member.workspaceId, workspaceId), ne(member.role, 'guest')));
  return row?.n ?? 0;
}

/**
 * A workspace's plan and team size in one query, looked up by slug so the
 * workspace layout can run it alongside its other queries (E3). Null when
 * there's no such workspace; the layout checks membership separately.
 */
export async function planSummaryBySlug(slug: string): Promise<(PlanState & { teamMembers: number }) | null> {
  const [row] = await db
    .select({
      status: subscription.status,
      plan: subscription.plan,
      trialEndsAt: workspace.trialEndsAt,
      planOverride: workspace.planOverride,
      planOverrideEndsAt: workspace.planOverrideEndsAt,
      planOverrideNote: workspace.planOverrideNote,
      teamMembers: sql<number>`(select count(*)::int from ${member} m where m.workspace_id = ${workspace.id} and m.role <> 'guest')`,
    })
    .from(workspace)
    .leftJoin(subscription, eq(subscription.workspaceId, workspace.id))
    .where(eq(workspace.slug, slug))
    .limit(1);
  if (!row) return null;
  return {
    ...planState(row, row.trialEndsAt, new Date(), {
      plan: row.planOverride ?? null,
      endsAt: row.planOverrideEndsAt ?? null,
      note: row.planOverrideNote ?? null,
    }),
    teamMembers: row.teamMembers,
  };
}

/**
 * When a new workspace's trial should end: 14 days from now, unless its
 * owner has had a trial before (one per person, so new workspaces can't
 * extend it). Null: no trial.
 */
export async function trialEndForNewWorkspace(ownerUserId: string, now = new Date()): Promise<Date | null> {
  const [had] = await db
    .select({ id: workspace.id })
    .from(workspace)
    .where(and(eq(workspace.userId, ownerUserId), isNotNull(workspace.trialEndsAt)))
    .limit(1);
  return had ? null : new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
}

/** Null when the workspace's plan includes `feature`, otherwise the message to show. */
export async function planGateProblem(workspaceId: string, feature: PlanFeature): Promise<string | null> {
  return planAllows(await getWorkspacePlan(workspaceId), feature) ? null : PLAN_GATE_MESSAGES[feature];
}

/**
 * Null when `adding` more team members fit the workspace's plan, otherwise
 * the message to show. Pending team invites count toward the cap so a
 * workspace can't invite past its limit and accept them all later.
 * `exceptInviteEmail` leaves out the invite being refreshed.
 */
export async function memberLimitProblem(
  workspaceId: string,
  { adding = 1, includePendingInvites = true, exceptInviteEmail }: {
    adding?: number;
    includePendingInvites?: boolean;
    exceptInviteEmail?: string;
  } = {},
): Promise<string | null> {
  const plan = await getWorkspacePlan(workspaceId);
  const max = PLAN_DETAILS[plan].maxMembers;
  if (max === null) return null;
  const [members, [pending]] = await Promise.all([
    teamMemberCount(workspaceId),
    includePendingInvites
      ? db
          .select({ n: count() })
          .from(workspaceInvite)
          .where(
            and(
              eq(workspaceInvite.workspaceId, workspaceId),
              eq(workspaceInvite.status, 'pending'),
              ne(workspaceInvite.role, 'guest'),
              gt(workspaceInvite.expiresAt, new Date()),
              exceptInviteEmail ? ne(workspaceInvite.email, exceptInviteEmail) : undefined,
            ),
          )
      : Promise.resolve([{ n: 0 }]),
  ]);
  return members + (pending?.n ?? 0) + adding > max ? memberLimitMessage(max, plan) : null;
}

/**
 * Revokes a workspace's Polar subscription immediately (the workspace is being
 * deleted). Throws, so the caller doesn't delete a workspace that would keep
 * being billed.
 */
export async function cancelWorkspaceSubscription(workspaceId: string): Promise<void> {
  const sub = await getWorkspaceSubscription(workspaceId);
  if (!sub?.polarSubscriptionId || sub.status === 'canceled') return;
  await polar.subscriptions.revoke(sub.polarSubscriptionId);
}
