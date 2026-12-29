import { describe, expect, it } from 'vitest';
import { parseLastWorkspace, workspaceSlugFromPath } from '@/lib/last-workspace';

describe('workspaceSlugFromPath', () => {
  it('reads the slug from workspace pages', () => {
    expect(workspaceSlugFromPath('/workspaces/acme')).toBe('acme');
    expect(workspaceSlugFromPath('/workspaces/acme-1795/projects/abc')).toBe('acme-1795');
  });

  it('ignores other pages and odd slugs', () => {
    expect(workspaceSlugFromPath('/home')).toBeNull();
    expect(workspaceSlugFromPath('/workspaces')).toBeNull();
    expect(workspaceSlugFromPath('/workspaces/')).toBeNull();
    expect(workspaceSlugFromPath('/workspaces/a%20b')).toBeNull();
    expect(workspaceSlugFromPath('/workspaces/%E0%A4%A')).toBeNull();
  });
});

describe('parseLastWorkspace', () => {
  it('accepts a slug and rejects anything else', () => {
    expect(parseLastWorkspace('acme')).toBe('acme');
    expect(parseLastWorkspace(undefined)).toBeNull();
    expect(parseLastWorkspace('')).toBeNull();
    expect(parseLastWorkspace('../x')).toBeNull();
  });
});
