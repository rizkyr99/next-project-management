import 'server-only';
import { db } from '@/db/drizzle';
import { parseAdminEmails } from '@/lib/admin';
import { GETTING_STARTED_NAME } from '@/lib/onboarding';
import { sql } from 'drizzle-orm';
import type { SignupPeriod, SignupProgress } from './signup-steps';

export interface SignupRow extends SignupProgress {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  /** Workspaces they created, also after handing one over. */
  workspaces: { name: string; slug: string }[];
  /** Last change anyone made in those workspaces. */
  lastActiveAt: Date | null;
}

/** Newest sign-ups counted at once; the page says so when it's reached. */
export const SIGNUPS_LIMIT = 1000;

/**
 * People who signed up on their own in the last `days` days, with how far
 * they got, newest first. Left out: Tide's admins, and people who joined
 * through an invitation (teammates and clients) and have no workspace of
 * their own. A workspace counts for whoever created it, so transferring it
 * neither removes its creator nor credits the new owner with the setup.
 *
 * Project and task follow the setup checklist's rules: the "Getting started"
 * project every workspace comes with doesn't count.
 */
export async function listSignups(days: SignupPeriod): Promise<SignupRow[]> {
  const admins = [...parseAdminEmails()];
  const notAdmin = admins.length
    ? sql`and lower(u.email) not in (${sql.join(admins.map((email) => sql`${email}`), sql`, `)})`
    : sql``;
  const result = await db.execute<{
    id: string;
    name: string;
    email: string;
    email_verified: boolean;
    signed_up_ms: number;
    workspaces: { name: string; slug: string }[] | null;
    created_project: boolean;
    added_task: boolean;
    invited_teammate: boolean;
    invited_client: boolean;
    active_after_week: boolean;
    last_active_ms: number | null;
  }>(sql`
    with created as (
      -- The first transfer's actor is the creator; without one, it's the owner.
      select w.id, coalesce(t.actor_id, w.user_id) as user_id
      from workspace w
      left join lateral (
        select l.actor_id from activity_log l
        where l.workspace_id = w.id and l.action = 'member.ownership_transferred'
        order by l.created_at
        limit 1
      ) t on true
    ), people as (
      select u.id, u.name, u.email, u.email_verified, u.created_at,
        array(select c.id from created c where c.user_id = u.id) as ws
      from "user" u
      where u.created_at >= now() - make_interval(days => ${days})
        ${notAdmin}
        and (
          exists (select 1 from created c where c.user_id = u.id)
          or not (
            exists (select 1 from member m where m.user_id = u.id)
            or exists (
              select 1 from workspace_invite i
              where lower(i.email) = lower(u.email) and i.created_at <= u.created_at
            )
          )
        )
      order by u.created_at desc
      limit ${SIGNUPS_LIMIT}
    )
    select p.id, p.name, p.email, p.email_verified,
      (extract(epoch from p.created_at) * 1000)::float8 as signed_up_ms,
      (
        select json_agg(json_build_object('name', w.name, 'slug', w.slug) order by w.created_at)
        from workspace w where w.id = any(p.ws)
      ) as workspaces,
      (
        coalesce(a.projects, 0) > 0
        or exists (select 1 from project x where x.workspace_id = any(p.ws) and x.name <> ${GETTING_STARTED_NAME})
      ) as created_project,
      (
        coalesce(a.tasks, 0) > 0
        or exists (
          select 1 from task t join project x on x.id = t.project_id
          where x.workspace_id = any(p.ws) and x.name <> ${GETTING_STARTED_NAME}
        )
      ) as added_task,
      (
        exists (select 1 from member m where m.workspace_id = any(p.ws) and m.user_id <> p.id and m.role <> 'guest')
        or exists (select 1 from workspace_invite i where i.workspace_id = any(p.ws) and i.role <> 'guest')
      ) as invited_teammate,
      (
        exists (select 1 from member m where m.workspace_id = any(p.ws) and m.role = 'guest')
        or exists (select 1 from workspace_invite i where i.workspace_id = any(p.ws) and i.role = 'guest')
      ) as invited_client,
      coalesce(a.last_at >= p.created_at + interval '7 days', false) as active_after_week,
      (extract(epoch from a.last_at) * 1000)::float8 as last_active_ms
    from people p
    left join lateral (
      select max(l.created_at) as last_at,
        count(*) filter (where l.action = 'project.created') as projects,
        count(*) filter (where l.action = 'task.created') as tasks
      from activity_log l where l.workspace_id = any(p.ws)
    ) a on true
    order by p.created_at desc
  `);

  return result.rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    emailVerified: r.email_verified,
    signedUpAt: new Date(Number(r.signed_up_ms)),
    workspaces: r.workspaces ?? [],
    createdWorkspace: (r.workspaces ?? []).length > 0,
    createdProject: r.created_project,
    addedTask: r.added_task,
    invitedTeammate: r.invited_teammate,
    invitedClient: r.invited_client,
    activeAfterWeek: r.active_after_week,
    lastActiveAt: r.last_active_ms === null ? null : new Date(Number(r.last_active_ms)),
  }));
}
