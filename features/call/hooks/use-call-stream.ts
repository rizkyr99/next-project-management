'use client';

import SimplePeer from 'simple-peer';
import { useEffect, useRef } from 'react';
import { startPolling } from '@/lib/polling';

export interface Participant {
  userId: string;
  name: string;
  image: string | null;
}

interface UseCallStreamOptions {
  projectId: string;
  /** In the call: heartbeat and signaling. Otherwise just who is in it. */
  inCall: boolean;
  onParticipants: (participants: Participant[]) => void;
  onSignal: (fromUserId: string, signalData: SimplePeer.SignalData) => void;
  /** No longer a member of this workspace. */
  onRemoved: () => void;
}

/** In the call: fast, for signaling and the heartbeat. Watching: who is in it. */
const IN_CALL_MS = 1_500;
const WATCHING_MS = 10_000;

type PollResponse = {
  participants: Participant[];
  signals: { fromUserId: string; signalType: string; payload: unknown }[];
};

/**
 * Polls /api/call/poll. While watching, it pauses in a hidden tab. In the
 * call it keeps going, so the heartbeat holds your place and signals arrive.
 */
export function useCallStream({ projectId, inCall, onParticipants, onSignal, onRemoved }: UseCallStreamOptions) {
  // Latest handlers without restarting polling each time they change.
  const handlers = useRef({ onParticipants, onSignal, onRemoved });
  useEffect(() => {
    handlers.current = { onParticipants, onSignal, onRemoved };
  });

  useEffect(() => {
    const url = `/api/call/poll?projectId=${projectId}${inCall ? '&inCall=1' : ''}`;
    // Participants are passed on when they change, and always on the first poll.
    let lastParticipants: string | null = null;
    let stop = () => {};

    stop = startPolling({
      intervalMs: inCall ? IN_CALL_MS : WATCHING_MS,
      runWhileHidden: inCall,
      poll: async (signal) => {
        const res = await fetch(url, { signal, cache: 'no-store' });
        if (res.status === 404) {
          stop();
          if (inCall) handlers.current.onRemoved();
          return;
        }
        if (!res.ok) return false;
        const msg = (await res.json()) as PollResponse;

        for (const sig of msg.signals) {
          try {
            const data = typeof sig.payload === 'string' ? JSON.parse(sig.payload) : sig.payload;
            handlers.current.onSignal(sig.fromUserId, data);
          } catch {
            // ignore a malformed signal
          }
        }

        const json = JSON.stringify(msg.participants);
        if (json !== lastParticipants) {
          lastParticipants = json;
          handlers.current.onParticipants(msg.participants);
        }
      },
    });

    return () => stop();
  }, [projectId, inCall]);
}
