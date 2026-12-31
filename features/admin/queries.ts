import 'server-only';
import { db } from '@/db/drizzle';
import {
  adminAuditLog,
  attachment,
  feedback,
  member,
  project,
  session,
  subscription,
  user,
  workspace,
} from '@/db/schema';
import { PREPAID_GRACE_DAYS } from '@/lib/prepaid';
import { planState, type PlanState } from '@/lib/subscription';
import { and, count, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';

export const ADMIN_PAGE_SIZE = 25;

export type WorkspacePlanFilter = 'all' | 'paid' | 'override' | 'trial' | 'free';
export type UserFilter = 'all' | 'verified' | 'unverified';
export type PlanSource = 'paid' | 'override' | 'trial' | 'free';

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, '\\$&');
}

function clampPage(page?: number): number {
  if (!page || !Number.isFinite(page) || page < 1) return 1;
  return Math.floor(page);
}

const paidSql = sql`(coalesce(${subscription.status} in ('active', 'trialing', 'past_due') and ${subscription.plan} in ('pro', 'studio'), false)
  or coalesce(${workspace.prepaidPlan} in ('pro', 'studio') and ${workspace.prepaidEndsAt} + make_interval(days => ${PREPAID_GRACE_DAYS}) > now(), false))`;
const activeOverrideSql = sql`coalesce(${workspace.planOverride} in ('pro', 'studio') and (${workspace.planOverrideEndsAt} is null or ${workspace.planOverrideEndsAt} > now()), false)`;
const activeTrialSql = sql`(${workspace.trialEndsAt} is not null and ${workspace.trialEndsAt} > now())`;

export interface AdminOverview {
  users: {
    total: number;
    verified: number;
    last7d: number;
    last30d: number;
  };
  workspaces: {
    total: number;
    paidPro: number;
    paidStudio: number;
    /** Subscribed by card through Polar: the monthly revenue. Prepaid plans aren't in these two. */
    polarPro: number;
    polarStudio: number;
    overridden: number;
    trial: number;
    free: number;
  };
  content: {
    projects: number;
    tasks: number;
    storageBytes: number;
    feedbackCount: number;
  };
  recentFeedback: AdminFeedbackRow[];
  recentAudit: AdminAuditRow[];
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const [userStats, wsStats, contentStats, recentFeedback, recentAudit] = await Promise.all([
    db.execute<{
      total: number;
      verified: number;
      last_7d: number;
      last_30d: number;
    }>(sql`
      select
        count(*)::int as total,
        count(*) filter (where email_verified)::int as verified,
        count(*) filter (where created_at >= now() - interval '7 days')::int as last_7d,
        count(*) filter (where created_at >= now() - interval '30 days')::int as last_30d
      from "user"
    `),
    db.execute<{
      total: number;
      paid_pro: number;
      paid_studio: number;
      polar_pro: number;
      polar_studio: number;
      overridden: number;
      trial: number;
      free: number;
    }>(sql`
      with states as (
        select
          w.id,
          polar.plan as polar_plan,
          array_remove(array[
            polar.plan,
            case when w.prepaid_plan in ('pro', 'studio') and w.prepaid_ends_at + make_interval(days => ${PREPAID_GRACE_DAYS}) > now() then w.prepaid_plan end
          ], null) as paid_plans,
          coalesce(w.plan_override in ('pro', 'studio') and (w.plan_override_ends_at is null or w.plan_override_ends_at > now()), false) as is_override,
          (w.trial_ends_at is not null and w.trial_ends_at > now()) as is_trial
        from workspace w
        left join subscription s on s.workspace_id = w.id
        cross join lateral (
          select case when s.status in ('active', 'trialing', 'past_due') and s.plan in ('pro', 'studio') then s.plan end as plan
        ) polar
      )
      select
        count(*)::int as total,
        count(*) filter (where 'pro' = any(paid_plans) and not 'studio' = any(paid_plans))::int as paid_pro,
        count(*) filter (where 'studio' = any(paid_plans))::int as paid_studio,
        count(*) filter (where polar_plan = 'pro')::int as polar_pro,
        count(*) filter (where polar_plan = 'studio')::int as polar_studio,
        count(*) filter (where is_override)::int as overridden,
        count(*) filter (where cardinality(paid_plans) = 0 and not is_override and is_trial)::int as trial,
        count(*) filter (where cardinality(paid_plans) = 0 and not is_override and not is_trial)::int as free
      from states
    `),
    db.execute<{
      projects: number;
      tasks: number;
      storage_bytes: string;
      feedback_count: number;
    }>(sql`
      select
        (select count(*)::int from project) as projects,
        (select count(*)::int from task) as tasks,
        coalesce((select sum(size)::bigint from attachment), 0)::text as storage_bytes,
        (select count(*)::int from feedback) as feedback_count
    `),
    listAdminFeedback({ page: 1, pageSize: 5 }),
    listAdminAuditLogs({ page: 1, pageSize: 8 }),
  ]);

  const u = userStats.rows[0];
  const w = wsStats.rows[0];
  const c = contentStats.rows[0];

  return {
    users: {
      total: Number(u?.total ?? 0),
      verified: Number(u?.verified ?? 0),
      last7d: Number(u?.last_7d ?? 0),
      last30d: Number(u?.last_30d ?? 0),
    },
    workspaces: {
      total: Number(w?.total ?? 0),
      paidPro: Number(w?.paid_pro ?? 0),
      paidStudio: Number(w?.paid_studio ?? 0),
      polarPro: Number(w?.polar_pro ?? 0),
      polarStudio: Number(w?.polar_studio ?? 0),
      overridden: Number(w?.overridden ?? 0),
      trial: Number(w?.trial ?? 0),
      free: Number(w?.free ?? 0),
    },
    content: {
      projects: Number(c?.projects ?? 0),
      tasks: Number(c?.tasks ?? 0),
      storageBytes: Number(c?.storage_bytes ?? 0),
      feedbackCount: Number(c?.feedback_count ?? 0),
    },
    recentFeedback: recentFeedback.rows,
    recentAudit: recentAudit.rows,
  };
}

export interface AdminWorkspaceRow {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  teamMembers: number;
  guests: number;
  projectCount: number;
  storageBytes: number;
  trialEndsAt: Date | null;
  planOverride: string | null;
  planOverrideEndsAt: Date | null;
  planOverrideNote: string | null;
  subscriptionPlan: string | null;
  subscriptionStatus: string | null;
  polarCurrentPeriodEnd: Date | null;
  planState: PlanState;
  source: PlanSource;
}

export async function listAdminWorkspaces(opts: {
  q?: string;
  filter?: WorkspacePlanFilter;
  page?: number;
  pageSize?: number;
} = {}) {
  const page = clampPage(opts.page);
  const pageSize = opts.pageSize ?? ADMIN_PAGE_SIZE;
  const filter = opts.filter ?? 'all';
  const query = opts.q?.trim() ?? '';

  const conditions: SQL[] = [];
  if (query) {
    const pattern = `%${escapeLike(query)}%`;
    conditions.push(
      or(
        ilike(workspace.name, pattern),
        ilike(workspace.slug, pattern),
        ilike(user.email, pattern),
        ilike(user.name, pattern),
      )!,
    );
  }

  switch (filter) {
    case 'paid':
      conditions.push(paidSql);
      break;
    case 'override':
      conditions.push(activeOverrideSql);
      break;
    case 'trial':
      conditions.push(sql`not (${paidSql}) and not (${activeOverrideSql}) and ${activeTrialSql}`);
      break;
    case 'free':
      conditions.push(sql`not (${paidSql}) and not (${activeOverrideSql}) and not (${activeTrialSql})`);
      break;
    case 'all':
      break;
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult, rows] = await Promise.all([
    db
      .select({ total: count() })
      .from(workspace)
      .innerJoin(user, eq(user.id, workspace.userId))
      .leftJoin(subscription, eq(subscription.workspaceId, workspace.id))
      .where(whereClause),
    db
      .select({
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        createdAt: workspace.createdAt,
        ownerId: user.id,
        ownerName: user.name,
        ownerEmail: user.email,
        trialEndsAt: workspace.trialEndsAt,
        planOverride: workspace.planOverride,
        planOverrideEndsAt: workspace.planOverrideEndsAt,
        planOverrideNote: workspace.planOverrideNote,
        prepaidPlan: workspace.prepaidPlan,
        prepaidEndsAt: workspace.prepaidEndsAt,
        subscriptionPlan: subscription.plan,
        subscriptionStatus: subscription.status,
        polarCurrentPeriodEnd: subscription.polarCurrentPeriodEnd,
        teamMembers: sql<number>`(select count(*)::int from ${member} m where m.workspace_id = ${workspace.id} and m.role <> 'guest')`,
        guests: sql<number>`(select count(*)::int from ${member} m where m.workspace_id = ${workspace.id} and m.role = 'guest')`,
        projectCount: sql<number>`(select count(*)::int from ${project} p where p.workspace_id = ${workspace.id})`,
        storageBytes: sql<string>`coalesce((select sum(a.size)::bigint from ${attachment} a join ${project} p on p.id = a.project_id where p.workspace_id = ${workspace.id}), 0)::text`,
      })
      .from(workspace)
      .innerJoin(user, eq(user.id, workspace.userId))
      .leftJoin(subscription, eq(subscription.workspaceId, workspace.id))
      .where(whereClause)
      .orderBy(desc(workspace.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
  ]);

  const now = new Date();
  const mapped: AdminWorkspaceRow[] = rows.map((r) => {
    const state = planState(
      { status: r.subscriptionStatus, plan: r.subscriptionPlan },
      r.trialEndsAt,
      now,
      { plan: r.planOverride, endsAt: r.planOverrideEndsAt, note: r.planOverrideNote },
      { plan: r.prepaidPlan, endsAt: r.prepaidEndsAt },
    );
    const source: PlanSource = state.overridden
      ? 'override'
      : state.paid
        ? 'paid'
        : state.onTrial
          ? 'trial'
          : 'free';

    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      createdAt: r.createdAt,
      ownerId: r.ownerId,
      ownerName: r.ownerName,
      ownerEmail: r.ownerEmail,
      teamMembers: Number(r.teamMembers ?? 0),
      guests: Number(r.guests ?? 0),
      projectCount: Number(r.projectCount ?? 0),
      storageBytes: Number(r.storageBytes ?? 0),
      trialEndsAt: r.trialEndsAt,
      planOverride: r.planOverride,
      planOverrideEndsAt: r.planOverrideEndsAt,
      planOverrideNote: r.planOverrideNote,
      subscriptionPlan: r.subscriptionPlan,
      subscriptionStatus: r.subscriptionStatus,
      polarCurrentPeriodEnd: r.polarCurrentPeriodEnd,
      planState: state,
      source,
    };
  });

  return {
    rows: mapped,
    total: Number(countResult[0]?.total ?? 0),
    page,
    pageSize,
  };
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: Date;
  workspaceCount: number;
  ownedWorkspaceCount: number;
  activeSessionCount: number;
}

export async function listAdminUsers(opts: {
  q?: string;
  filter?: UserFilter;
  page?: number;
  pageSize?: number;
} = {}) {
  const page = clampPage(opts.page);
  const pageSize = opts.pageSize ?? ADMIN_PAGE_SIZE;
  const filter = opts.filter ?? 'all';
  const query = opts.q?.trim() ?? '';

  const conditions: SQL[] = [];
  if (query) {
    const pattern = `%${escapeLike(query)}%`;
    conditions.push(or(ilike(user.email, pattern), ilike(user.name, pattern))!);
  }
  if (filter === 'verified') {
    conditions.push(eq(user.emailVerified, true));
  } else if (filter === 'unverified') {
    conditions.push(eq(user.emailVerified, false));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult, rows] = await Promise.all([
    db.select({ total: count() }).from(user).where(whereClause),
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
        workspaceCount: sql<number>`(select count(*)::int from ${member} m where m.user_id = "user"."id")`,
        ownedWorkspaceCount: sql<number>`(select count(*)::int from ${workspace} w where w.user_id = "user"."id")`,
        activeSessionCount: sql<number>`(select count(*)::int from ${session} s where s.user_id = "user"."id" and s.expires_at > now())`,
      })
      .from(user)
      .where(whereClause)
      .orderBy(desc(user.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
  ]);

  return {
    rows: rows.map<AdminUserRow>((r) => ({
      ...r,
      workspaceCount: Number(r.workspaceCount ?? 0),
      ownedWorkspaceCount: Number(r.ownedWorkspaceCount ?? 0),
      activeSessionCount: Number(r.activeSessionCount ?? 0),
    })),
    total: Number(countResult[0]?.total ?? 0),
    page,
    pageSize,
  };
}

export interface AdminFeedbackRow {
  id: string;
  message: string;
  page: string | null;
  emailedAt: Date | null;
  createdAt: Date;
  userName: string | null;
  userEmail: string | null;
  workspaceName: string | null;
  workspaceSlug: string | null;
}

export async function listAdminFeedback(opts: { page?: number; pageSize?: number } = {}) {
  const page = clampPage(opts.page);
  const pageSize = opts.pageSize ?? ADMIN_PAGE_SIZE;

  const [countResult, rows] = await Promise.all([
    db.select({ total: count() }).from(feedback),
    db
      .select({
        id: feedback.id,
        message: feedback.message,
        page: feedback.page,
        emailedAt: feedback.emailedAt,
        createdAt: feedback.createdAt,
        userName: user.name,
        userEmail: user.email,
        workspaceName: workspace.name,
        workspaceSlug: workspace.slug,
      })
      .from(feedback)
      .leftJoin(user, eq(user.id, feedback.userId))
      .leftJoin(workspace, eq(workspace.id, feedback.workspaceId))
      .orderBy(desc(feedback.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
  ]);

  return {
    rows: rows as AdminFeedbackRow[],
    total: Number(countResult[0]?.total ?? 0),
    page,
    pageSize,
  };
}

export interface AdminAuditRow {
  id: string;
  actorId: string | null;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  targetLabel: string | null;
  reason: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export async function listAdminAuditLogs(opts: { page?: number; pageSize?: number } = {}) {
  const page = clampPage(opts.page);
  const pageSize = opts.pageSize ?? ADMIN_PAGE_SIZE;

  const [countResult, rows] = await Promise.all([
    db.select({ total: count() }).from(adminAuditLog),
    db
      .select({
        id: adminAuditLog.id,
        actorId: adminAuditLog.actorId,
        actorEmail: adminAuditLog.actorEmail,
        action: adminAuditLog.action,
        targetType: adminAuditLog.targetType,
        targetId: adminAuditLog.targetId,
        targetLabel: adminAuditLog.targetLabel,
        reason: adminAuditLog.reason,
        metadata: adminAuditLog.metadata,
        createdAt: adminAuditLog.createdAt,
      })
      .from(adminAuditLog)
      .orderBy(desc(adminAuditLog.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
  ]);

  return {
    rows: rows as AdminAuditRow[],
    total: Number(countResult[0]?.total ?? 0),
    page,
    pageSize,
  };
}
