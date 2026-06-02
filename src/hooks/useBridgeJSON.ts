/**
 * useBridgeJSON — fetch JSON from an authenticated bridge endpoint.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BRIDGE_URL, bridgeHeaders } from '../lib/bridge';

export type BridgeJSONStatus = 'idle' | 'loading' | 'ok' | 'missing' | 'error';

export interface BridgeJSONState<T> {
  data: T | null;
  status: BridgeJSONStatus;
  error?: string;
  reload: () => void;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function useBridgeJSON<T = unknown>(endpoint: string): BridgeJSONState<T> {
  const [state, setState] = useState<{ data: T | null; status: BridgeJSONStatus; error?: string }>({
    data: null,
    status: 'idle',
  });
  const cancelledRef = useRef(false);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    cancelledRef.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- enter loading state before the bridge request resolves
    setState((prev) => ({ ...prev, status: 'loading' }));

    fetch(`${BRIDGE_URL}${endpoint}`, { headers: bridgeHeaders() })
      .then(async (res) => {
        if (cancelledRef.current) return;
        if (res.status === 404) {
          setState({ data: null, status: 'missing' });
          return;
        }
        if (!res.ok) {
          setState({ data: null, status: 'error', error: `bridge returned ${res.status}` });
          return;
        }
        const parsed = (await res.json()) as T;
        setState({ data: parsed, status: 'ok' });
      })
      .catch((err) => {
        if (cancelledRef.current) return;
        setState({ data: null, status: 'error', error: errorMessage(err) });
      });

    return () => {
      cancelledRef.current = true;
    };
  }, [endpoint, reloadKey]);

  return { ...state, reload };
}
