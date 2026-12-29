'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { startPolling } from '@/lib/polling';

const POLL_MS = 5_000;

/**
 * Keeps an open project view in sync with changes made by others.
 *
 * - Every few seconds it asks /api/tasks/poll for the project's snapshot, and
 *   refreshes the page while the snapshot differs from the rendered one. A
 *   refresh that doesn't land (Next can fold it into one already in flight)
 *   is retried on the next poll, instead of being forgotten.
 * - While the tab is hidden it stops polling, so idle tabs cost nothing. On
 *   return it polls straight away and catches up.
 * - If a poll fails (a deploy, an expired session), it backs off up to a
 *   minute.
 * - A change the page already shows isn't refreshed again. Your own saves
 *   revalidate the page straight away, so hearing about them moments later
 *   would only add a redundant refresh, and Next queues your next action
 *   behind any refresh in flight.
 */
export function useTaskStream(projectId: string, initialSnapshot?: string) {
  const router = useRouter();
  // The last snapshot seen; starts at the server render's.
  const snapshotRef = useRef(initialSnapshot);
  // The snapshot of the data currently rendered (from the latest render).
  const renderedRef = useRef(initialSnapshot);

  useEffect(() => {
    snapshotRef.current = initialSnapshot;
    renderedRef.current = initialSnapshot;
  }, [initialSnapshot]);

  useEffect(() => {
    if (!projectId) return;
    return startPolling({
      intervalMs: POLL_MS,
      poll: async (signal) => {
        const res = await fetch(`/api/tasks/poll?projectId=${projectId}`, { signal, cache: 'no-store' });
        if (!res.ok) return false;
        const { snapshot } = (await res.json()) as { snapshot: string };
        const previous = snapshotRef.current;
        snapshotRef.current = snapshot;
        // No previous snapshot: this is the baseline.
        if (previous === undefined) return;
        // Compared with what's rendered, not with the last poll: if a refresh
        // for this snapshot was dropped, the page still shows an older one,
        // and the next poll asks again.
        if (snapshot !== renderedRef.current) router.refresh();
      },
    });
  }, [projectId, router]);
}
