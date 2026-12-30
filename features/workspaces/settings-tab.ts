const TABS = ['general', 'members', 'labels', 'templates', 'billing', 'danger'] as const;

/** The workspace settings tab named by ?tab=, General when it's missing or unknown. */
export function settingsTab(tab: string | null | undefined): (typeof TABS)[number] {
  return TABS.find((t) => t === tab) ?? 'general';
}
