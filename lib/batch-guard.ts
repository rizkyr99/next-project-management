import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/db/drizzle';

/** Postgres SQLSTATE for division_by_zero, which batchAssert uses to abort. */
const DIVISION_BY_ZERO = '22012';

/**
 * A `db.batch` statement that aborts the whole batch (one transaction) unless
 * `condition` holds when it runs. The HTTP driver can't hold a transaction
 * open while JavaScript decides, so a check that must see the same state as
 * the writes goes into the batch: lock the rows first, then assert, then write.
 * A failed assertion surfaces as an error that isBatchAssertFailure recognizes.
 */
export function batchAssert(condition: SQL) {
  return db.select({ ok: sql<number>`1 / (case when ${condition} then 1 else 0 end)` }).from(sql`(select 1) as guard`);
}

/** True when `error` (or its cause chain) is a failed batchAssert. */
export function isBatchAssertFailure(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth++) {
    if (typeof current === 'object' && 'code' in current && current.code === DIVISION_BY_ZERO) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
