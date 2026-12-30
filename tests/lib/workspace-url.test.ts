import { describe, expect, it } from 'vitest';
import { workspaceUrlCandidates, workspaceUrlFromName } from '@/lib/workspace-url';
import { workspaceFormSchema } from '@/features/workspaces/schema';

describe('workspaceUrlFromName', () => {
  it.each([
    ['Tide Corp Design', 'tide-corp-design'],
    ['  Café Studio & Co. ', 'cafe-studio-co'],
    ["Rizky's Studio", 'rizkys-studio'],
    ['株式会社', 'workspace'],
    ['!!!', 'workspace'],
    ['   ', ''],
    ['', ''],
  ])('%s → %s', (name, url) => {
    expect(workspaceUrlFromName(name)).toBe(url);
  });

  it('always passes the form rules, even for the longest names', () => {
    for (const name of ['a'.repeat(100), 'ab '.repeat(33), `${'a'.repeat(47)} bc`, 'ﬁne ½ Größe']) {
      for (const url of workspaceUrlCandidates(workspaceUrlFromName(name))) {
        expect(workspaceFormSchema.safeParse({ name, url }).success, url).toBe(true);
      }
    }
  });
});
