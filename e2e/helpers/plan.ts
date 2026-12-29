import { testDb } from './db';

/**
 * Ends a test workspace's Studio trial (E2), so it's on Free: a new workspace
 * starts on a 14-day trial. Specs that check Free's limits call this first.
 */
export async function endTrial(slug: string) {
  const sql = await testDb();
  await sql`update workspace set trial_ends_at = now() - interval '1 day' where slug = ${slug}`;
}

/**
 * Puts a test workspace on Studio (full access) without Polar, so specs
 * exercising client guests, approvals, share links, calendar, workload or
 * saved templates can run without external billing.
 */
export async function makePro(slug: string, plan: 'pro' | 'studio' = 'studio') {
  const sql = await testDb();
  await sql`
    insert into subscription (id, workspace_id, polar_customer_id, status, plan, updated_at)
    select gen_random_uuid()::text, w.id, 'cust_e2e_' || w.id, 'active', ${plan}, now()
    from workspace w where w.slug = ${slug}
    on conflict (workspace_id) do update set status = 'active', plan = ${plan}
  `;
}
