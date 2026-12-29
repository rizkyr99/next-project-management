import { z } from 'zod';

const idSchema = z.string().trim().min(1, 'Missing ID').max(120);
const optionalNoteSchema = z
  .string()
  .trim()
  .max(240, 'Keep notes under 240 characters.')
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null));

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses an optional expiry string (`YYYY-MM-DD` or ISO timestamp) into a Date.
 * Date-only inputs represent the end of that UTC day so "expires on May 1"
 * stays active through May 1.
 */
export function parseOverrideExpiry(raw: string | null | undefined, now = new Date()): Date | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const iso = DATE_ONLY_RE.test(trimmed) ? `${trimmed}T23:59:59.999Z` : trimmed;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    throw new z.ZodError([
      {
        code: 'custom',
        path: ['expiresAt'],
        message: 'Enter a valid expiry date.',
      },
    ]);
  }
  if (parsed <= now) {
    throw new z.ZodError([
      {
        code: 'custom',
        path: ['expiresAt'],
        message: 'Expiry date must be in the future.',
      },
    ]);
  }
  return parsed;
}

export const setPlanOverrideSchema = z.object({
  workspaceId: idSchema,
  plan: z.enum(['pro', 'studio']),
  expiresAt: z.string().trim().max(40).optional().nullable(),
  note: optionalNoteSchema,
});

export const clearPlanOverrideSchema = z.object({
  workspaceId: idSchema,
  reason: optionalNoteSchema,
});

export const extendTrialSchema = z.object({
  workspaceId: idSchema,
  days: z.coerce.number().int().min(1, 'Add at least 1 day.').max(365, 'Extend by at most 365 days at a time.'),
  reason: optionalNoteSchema,
});

export const endTrialSchema = z.object({
  workspaceId: idSchema,
  reason: optionalNoteSchema,
});

export const verifyUserEmailSchema = z.object({
  userId: idSchema,
  reason: optionalNoteSchema,
});

export const revokeUserSessionsSchema = z.object({
  userId: idSchema,
  reason: optionalNoteSchema,
});
