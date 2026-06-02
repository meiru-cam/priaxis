import { useEffect, useState } from 'react';
import { BRIDGE_URL, bridgeHeaders } from '../../../lib/bridge';

export interface DailyAffirmation {
  date: string;
  text: string;
  source: 'louisehay.com' | 'seed' | string;
  originalDate?: string;
  fromFallback: boolean;
}

interface State {
  loading: boolean;
  data: DailyAffirmation | null;
  error: Error | null;
}

/**
 * Fetch a Louise Hay quote.
 *
 * Pass no argument (or today's YYYY-MM-DD) to get today's quote — the bridge
 * lazy-scrapes louisehay.com if needed and falls back to a past entry if the
 * scrape fails.
 *
 * Pass a past YYYY-MM-DD to look up the bridge's archived JSONL. Returns
 * 404 (rejects with `not_captured`) if that day was never recorded — past
 * dates never get synthesized fallbacks.
 */
// 8s ceiling so a stuck bridge / saturated connection pool transitions to an
// error state rather than leaving the UI on "Loading…" forever.
const FETCH_TIMEOUT_MS = 8000;

/** Local-time YYYY-MM-DD (not UTC) — matches how the rest of the app keys days. */
const localTodayKey = (): string => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};

export async function fetchDailyAffirmation(date?: string): Promise<DailyAffirmation> {
  const url = date ? `${BRIDGE_URL}/affirmation/daily?date=${encodeURIComponent(date)}` : `${BRIDGE_URL}/affirmation/daily`;
  const r = await fetch(url, { headers: bridgeHeaders(), signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (r.status === 404) {
    const err = new Error('not_captured') as Error & { status?: number };
    err.status = 404;
    throw err;
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as DailyAffirmation;
}

export function useDailyAffirmation(date?: string): State {
  const [state, setState] = useState<State>({ loading: true, data: null, error: null });

  useEffect(() => {
    // Future dates can never have a captured affirmation — skip the doomed fetch
    // (and its 404 console noise) and show the not-captured state directly.
    if (date && date > localTodayKey()) {
      setState({ loading: false, data: null, error: Object.assign(new Error('not_captured'), { status: 404 }) });
      return;
    }
    let cancelled = false;
    setState({ loading: true, data: null, error: null });
    fetchDailyAffirmation(date)
      .then((data) => {
        if (!cancelled) setState({ loading: false, data, error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setState({
            loading: false,
            data: null,
            error: err instanceof Error ? err : new Error(String(err)),
          });
        }
      });
    return () => { cancelled = true; };
  }, [date]);

  return state;
}
