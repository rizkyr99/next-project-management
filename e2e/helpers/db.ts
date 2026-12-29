import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env' });

// The production Neon branch. E2E writes test data, so it must never run there.
const PRODUCTION_BRANCH_ID = 'br-small-wildflower-a14679rq';

let checked = false;

/** A SQL client for E2E assertions, guarded against ever pointing at production. */
export async function testDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set for E2E');
  const sql = neon(url);
  if (!checked) {
    const [row] = await sql`select current_setting('neon.branch_id', true) as branch`;
    const branch: unknown = row?.branch;
    // Fail closed: an unidentifiable database is treated like production.
    if (typeof branch !== 'string' || branch === '') {
      throw new Error('Refusing to run E2E: cannot identify the Neon branch behind DATABASE_URL.');
    }
    if (branch === PRODUCTION_BRANCH_ID) {
      throw new Error('Refusing to run E2E against the production database. Point .env at a dev branch.');
    }
    checked = true;
  }
  return sql;
}

type Sql = Awaited<ReturnType<typeof testDb>>;

/**
 * Reserves `count` task numbers on a project, like the app does
 * (lib/task-number.ts), and returns the first. Specs that insert tasks with
 * SQL need it: `task.number` is required and unique per project, and the
 * project's counter must move past it so tasks added later don't collide.
 */
export async function reserveTaskNumbers(sql: Sql, projectId: string, count = 1): Promise<number> {
  const [row] = await sql`update project set next_task_number = next_task_number + ${count}
    where id = ${projectId} returning next_task_number`;
  if (!row) throw new Error(`Project ${projectId} not found while reserving task numbers`);
  return Number(row.next_task_number) - count;
}
