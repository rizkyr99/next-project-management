/** Postgres SQLSTATE for unique_violation. */
const UNIQUE_VIOLATION = '23505';
/** Postgres SQLSTATE for foreign_key_violation. */
const FOREIGN_KEY_VIOLATION = '23503';

function hasCode(error: unknown, code: string): boolean {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth++) {
    if (typeof current === 'object' && 'code' in current && current.code === code) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** True when `error` (or its cause chain) is a foreign key violation: a row it points at is gone. */
export function isForeignKeyViolation(error: unknown): boolean {
  return hasCode(error, FOREIGN_KEY_VIOLATION);
}

/**
 * True when `error` (or any error in its `cause` chain) is a Postgres unique
 * constraint violation. Drizzle wraps driver errors in `DrizzleQueryError`, so
 * the SQLSTATE code may sit one or more levels down.
 */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth++) {
    if (typeof current === 'object' && 'code' in current && current.code === UNIQUE_VIOLATION) {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
