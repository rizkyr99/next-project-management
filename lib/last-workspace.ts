/**
 * The workspace someone opened last, remembered per browser so `/home` (where
 * people land after sign-in or from `/`) can take them back to it instead of
 * their first workspace. Only a hint: `/home` still checks membership.
 */
export const LAST_WORKSPACE_COOKIE = 'tide-last-workspace';

/** One year: the hint should outlive any session. */
export const LAST_WORKSPACE_MAX_AGE = 60 * 60 * 24 * 365;

const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/i;

/** The workspace slug in `/workspaces/<slug>/...`, or null for other pages. */
export function workspaceSlugFromPath(pathname: string): string | null {
  const match = /^\/workspaces\/([^/]+)/.exec(pathname);
  if (!match) return null;
  let slug: string;
  try {
    slug = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  return SLUG.test(slug) ? slug : null;
}

/** A stored cookie value, if it still looks like a slug. */
export function parseLastWorkspace(value: string | undefined): string | null {
  return value && SLUG.test(value) ? value : null;
}
