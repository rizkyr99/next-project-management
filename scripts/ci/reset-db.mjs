#!/usr/bin/env node
/**
 * Empties an E2E shard's Neon branch so `npm run db:migrate` rebuilds it from
 * this commit's migrations alone.
 *
 * The branch is a copy of the dev database, whose schema follows develop. A PR
 * into main that isn't a release (a hotfix) runs older code than that schema,
 * and fails on columns it doesn't know. The tests create all their own data,
 * so nothing from the copy is needed.
 *
 * Refuses to touch any branch but the one this job just created.
 *
 * Env: DATABASE_URL (the shard's branch, direct), BRANCH_ID.
 */
import { neon } from '@neondatabase/serverless';

const { DATABASE_URL, BRANCH_ID } = process.env;
if (!DATABASE_URL || !BRANCH_ID) {
  console.error('::error::DATABASE_URL and BRANCH_ID are required.');
  process.exit(1);
}

const sql = neon(DATABASE_URL);
const [row] = await sql`select current_setting('neon.branch_id', true) as branch`;
if (row?.branch !== BRANCH_ID) {
  console.error(`::error::Refusing to reset: DATABASE_URL is branch "${row?.branch}", not ${BRANCH_ID}.`);
  process.exit(1);
}

// Drizzle records applied migrations in the "drizzle" schema.
await sql`drop schema if exists drizzle cascade`;
await sql`drop schema if exists public cascade`;
await sql`create schema public`;
console.log(`Emptied branch ${BRANCH_ID}; migrations rebuild it next.`);
