import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startPolling } from '@/lib/polling';

// A minimal document: visibility and its change event.
let visibility: 'visible' | 'hidden' = 'visible';
const listeners = new Set<() => void>();
const setVisibility = (v: 'visible' | 'hidden') => {
  visibility = v;
  listeners.forEach((fn) => fn());
};

beforeEach(() => {
  vi.useFakeTimers();
  visibility = 'visible';
  listeners.clear();
  vi.stubGlobal('document', {
    get visibilityState() {
      return visibility;
    },
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('startPolling', () => {
  it('polls at once, then every interval', async () => {
    const poll = vi.fn(async () => {});
    const stop = startPolling({ intervalMs: 1000, poll });
    await vi.advanceTimersByTimeAsync(0);
    expect(poll).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(poll).toHaveBeenCalledTimes(4);
    stop();
  });

  it('never overlaps a slow poll', async () => {
    let finish = () => {};
    const poll = vi.fn(() => new Promise<void>((r) => (finish = r)));
    const stop = startPolling({ intervalMs: 1000, poll });
    await vi.advanceTimersByTimeAsync(5000);
    expect(poll).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(1000);
    expect(poll).toHaveBeenCalledTimes(2);
    stop();
  });

  it('stops while hidden and catches up at once when shown', async () => {
    const poll = vi.fn(async () => {});
    const stop = startPolling({ intervalMs: 1000, poll });
    await vi.advanceTimersByTimeAsync(0);
    setVisibility('hidden');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(poll).toHaveBeenCalledTimes(1);
    setVisibility('visible');
    await vi.advanceTimersByTimeAsync(0);
    expect(poll).toHaveBeenCalledTimes(2);
    stop();
  });

  it('keeps going while hidden with runWhileHidden', async () => {
    visibility = 'hidden';
    const poll = vi.fn(async () => {});
    const stop = startPolling({ intervalMs: 1000, poll, runWhileHidden: true });
    await vi.advanceTimersByTimeAsync(2000);
    expect(poll).toHaveBeenCalledTimes(3);
    stop();
  });

  it('backs off after failures and resets after a success', async () => {
    let fail = true;
    const poll = vi.fn(async () => (fail ? false : undefined));
    const stop = startPolling({ intervalMs: 1000, poll, maxBackoffMs: 4000 });
    await vi.advanceTimersByTimeAsync(0); // 1st, fails: next in 2 s
    await vi.advanceTimersByTimeAsync(2000); // 2nd, fails: next in 4 s
    expect(poll).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3999);
    expect(poll).toHaveBeenCalledTimes(2);
    fail = false;
    await vi.advanceTimersByTimeAsync(1); // 3rd, succeeds: next in 1 s
    await vi.advanceTimersByTimeAsync(1000);
    expect(poll).toHaveBeenCalledTimes(4);
    stop();
  });

  it('stops for good and aborts the poll in flight', async () => {
    let seen: AbortSignal | undefined;
    const poll = vi.fn((signal: AbortSignal) => {
      seen = signal;
      return new Promise<void>(() => {});
    });
    const stop = startPolling({ intervalMs: 1000, poll });
    stop();
    expect(seen?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(poll).toHaveBeenCalledTimes(1);
  });
});
