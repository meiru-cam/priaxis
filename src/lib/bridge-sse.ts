/**
 * Module-scoped singleton EventSource for the bridge `/sse` stream.
 *
 * Multiple React hooks (useBridgePatchListener, useReviewDraftListener) used to
 * each open their own EventSource. With React StrictMode double-mounting plus
 * any render churn that re-ran the effects, the page could briefly hold 6+
 * concurrent SSE connections — saturating Chrome's HTTP/1.1 6-connection-per-
 * origin pool and starving CORS preflights for every other bridge fetch
 * (notably `/affirmation/daily`, which then hung forever).
 *
 * Sharing one EventSource keeps that count at ~1 regardless of subscriber
 * count, which leaves plenty of pool capacity for normal fetches. Listeners
 * are ref-counted; the connection is opened on first subscribe and torn down
 * shortly after the last unsubscribe (with a small grace window so StrictMode's
 * synchronous unmount/remount doesn't thrash it).
 */

import { BRIDGE_URL, BRIDGE_TOKEN } from './bridge';

export type BridgeSSEMessage = { type?: string; [k: string]: unknown };
type Listener = (msg: BridgeSSEMessage) => void;

const STRICTMODE_GRACE_MS = 100;
const RECONNECT_DELAY_MS = 5000;

let es: EventSource | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<Listener>();

function connect() {
  if (es) return;
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }

  const url = BRIDGE_TOKEN
    ? `${BRIDGE_URL}/sse?token=${encodeURIComponent(BRIDGE_TOKEN)}`
    : `${BRIDGE_URL}/sse`;

  const current = new EventSource(url);
  es = current;

  current.onmessage = (event) => {
    let msg: BridgeSSEMessage;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    for (const l of listeners) {
      try {
        l(msg);
      } catch {
        // One bad listener shouldn't stop the rest.
      }
    }
  };

  current.onerror = () => {
    current.close();
    if (es === current) es = null;
    if (listeners.size > 0 && !reconnectTimer) {
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, RECONNECT_DELAY_MS);
    }
  };
}

export function subscribeBridgeSSE(listener: Listener): () => void {
  listeners.add(listener);
  if (!es && !reconnectTimer) connect();

  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    // Defer close so a StrictMode-style unmount/remount or near-simultaneous
    // resubscribe by a sibling hook can re-use the existing connection.
    if (closeTimer) clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      closeTimer = null;
      if (listeners.size > 0) return;
      es?.close();
      es = null;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    }, STRICTMODE_GRACE_MS);
  };
}
