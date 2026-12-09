/**
 * Short polling for live updates.
 *
 * Each poll is an ordinary request that returns at once. Long-lived streams
 * (SSE) kept a Vercel function open for minutes per open tab, and Vercel bills
 * the memory of a function for as long as it is open, idle or not. A poll that
 * takes a few milliseconds costs almost nothing.
 *
 * - Polls never overlap: the next one is scheduled when the last one ends.
 * - While the tab is hidden, polling stops (unless `runWhileHidden`). When the
 *   tab is shown again, it polls straight away to catch up.
 * - A failed poll (a throw, or `poll` returning `false`) backs off, doubling
 *   the delay up to `maxBackoffMs`.
 *
 * Returns a function that stops polling and aborts a poll in flight.
 */
export function startPolling({
  intervalMs,
  poll,
  runWhileHidden = false,
  maxBackoffMs = 60_000,
}: {
  intervalMs: number;
  poll: (signal: AbortSignal) => Promise<boolean | void>;
  runWhileHidden?: boolean;
  maxBackoffMs?: number;
}): () => void {
  let stopped = false;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | null = null;
  let delay = intervalMs;

  const paused = () => !runWhileHidden && document.visibilityState === 'hidden';

  const schedule = () => {
    clearTimeout(timer);
    if (!stopped && !paused()) timer = setTimeout(tick, delay);
  };

  const tick = async () => {
    if (stopped || running || paused()) return;
    running = true;
    controller = new AbortController();
    let ok = true;
    try {
      ok = (await poll(controller.signal)) !== false;
    } catch {
      ok = false;
    } finally {
      running = false;
      controller = null;
    }
    delay = ok ? intervalMs : Math.min(Math.max(delay * 2, intervalMs * 2), maxBackoffMs);
    schedule();
  };

  const onVisibility = () => {
    if (paused()) clearTimeout(timer);
    else void tick();
  };

  document.addEventListener('visibilitychange', onVisibility);
  void tick();

  return () => {
    stopped = true;
    clearTimeout(timer);
    controller?.abort();
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
