/** Leaves room for the `-2` or random ending a taken URL gets (the limit is 100). */
const MAX_LENGTH = 48;

/**
 * A workspace URL made from its name: "Café Studio & Co." → "cafe-studio-co".
 * Names with no Latin letters or digits get "workspace"; an empty name, "".
 */
export function workspaceUrlFromName(name: string): string {
  if (!name.trim()) return '';
  const words = name
    .normalize('NFKD')
    .replace(/[\p{M}'’]/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const url = words.join('-').slice(0, MAX_LENGTH).replace(/-$/, '');
  return url || 'workspace';
}

/** The URLs to try, in order, when one made from a name may be taken. */
export function workspaceUrlCandidates(url: string): string[] {
  return [url, `${url}-2`, `${url}-3`, `${url}-${crypto.randomUUID().slice(0, 8)}`];
}
