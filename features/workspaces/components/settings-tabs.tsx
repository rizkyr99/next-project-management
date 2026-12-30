'use client';

import { Tabs } from '@/components/ui/tabs';
import { useSearchParams } from 'next/navigation';
import { settingsTab } from '../settings-tab';

/**
 * Workspace settings tabs. The open tab is always the one in ?tab=, so links
 * and shortcuts to a tab work whichever tab was last clicked.
 */
export function SettingsTabs({ children }: { readonly children: React.ReactNode }) {
  const searchParams = useSearchParams();

  const openTab = (tab: string) => {
    const next = new URLSearchParams(searchParams);
    if (settingsTab(tab) === 'general') next.delete('tab');
    else next.set('tab', tab);
    // Every tab is already on the page: change the URL without loading it again.
    window.history.replaceState(null, '', next.size ? `?${next}` : window.location.pathname);
  };

  return (
    <Tabs value={settingsTab(searchParams.get('tab'))} onValueChange={openTab}>
      {children}
    </Tabs>
  );
}
