/**
 * Human-readable task identifiers (e.g. NP-1, GC-4, SO-2).
 *
 * Pure helpers kept separate from the database so both client components and
 * unit tests can import them without pulling in server modules.
 */

const IDENTIFIER_RE = /^([A-Za-z][A-Za-z0-9]{1,9})-(\d{1,7})$/;
const KEY_RE = /^[A-Z][A-Z0-9]{1,5}$/;

/**
 * Derive a short uppercase project key from a project name.
 * Splits whitespace, punctuation, and camelCase boundaries:
 *   "NeatPost"        -> "NP"
 *   "GymCore"         -> "GC"
 *   "Shared Ops"      -> "SO"
 *   "Getting started" -> "GS"
 *   "Backend"         -> "BAC"
 */
export function deriveProjectKey(name: string): string {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);

  if (words.length === 0) return 'PRJ';

  let raw: string;
  if (words.length === 1) {
    raw = words[0].slice(0, 3);
  } else {
    raw = words
      .slice(0, 4)
      .map((w) => w[0])
      .join('');
  }

  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleaned || !/^[A-Z]/.test(cleaned)) return 'PRJ';
  if (cleaned.length < 2) return `${cleaned}P`;
  return cleaned.slice(0, 6);
}

/**
 * Pick a workspace-unique project key, appending a numeric suffix (NP2, NP3…)
 * if the derived key is already taken.
 */
export function pickUniqueProjectKey(name: string, takenKeys: Iterable<string>): string {
  const taken = new Set<string>();
  for (const k of takenKeys) taken.add(k.toUpperCase());

  const base = deriveProjectKey(name);
  if (!taken.has(base)) return base;

  const prefix = base.slice(0, 4);
  for (let n = 2; n < 100; n++) {
    const candidate = `${prefix}${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${prefix.slice(0, 2)}${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function isValidProjectKey(value: string): boolean {
  return KEY_RE.test(value);
}

/** Format a task's display identifier (e.g. "NP-1"), or null when unavailable. */
export function formatTaskId(
  projectKey: string | null | undefined,
  number: number | null | undefined,
): string | null {
  if (!projectKey || typeof number !== 'number' || !Number.isInteger(number) || number <= 0) {
    return null;
  }
  return `${projectKey}-${number}`;
}

/** Parse a user query like "np-4" or "GC-12" into `{ key: "NP", number: 4 }`. */
export function parseTaskIdentifier(input: string): { key: string; number: number } | null {
  const match = IDENTIFIER_RE.exec(input.trim());
  if (!match) return null;
  const num = Number.parseInt(match[2], 10);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return { key: match[1].toUpperCase(), number: num };
}
