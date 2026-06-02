/**
 * useVaultJSON — fetch and parse a JSON file from the Obsidian vault via the bridge.
 * Bridge /obsidian/note returns { content: string }; we JSON.parse it.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BRIDGE_URL, bridgeHeaders } from '../lib/bridge';

export type VaultJSONStatus = 'idle' | 'loading' | 'ok' | 'missing' | 'error';

export interface VaultJSONState<T> {
  data: T | null;
  status: VaultJSONStatus;
  error?: string;
  reload: () => void;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function useVaultJSON<T = unknown>(path: string): VaultJSONState<T> {
  const [state, setState] = useState<{ data: T | null; status: VaultJSONStatus; error?: string }>({
    data: null,
    status: 'idle',
  });
  const cancelledRef = useRef(false);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    cancelledRef.current = false;
    setState((prev) => ({ ...prev, status: 'loading' }));

    fetch(`${BRIDGE_URL}/obsidian/note?path=${encodeURIComponent(path)}`, {
      headers: bridgeHeaders(),
    })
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
        const json = (await res.json()) as { content?: string };
        try {
          const parsed = JSON.parse(json.content ?? '') as T;
          setState({ data: parsed, status: 'ok' });
        } catch (parseErr) {
          setState({ data: null, status: 'error', error: `JSON parse failed: ${errorMessage(parseErr)}` });
        }
      })
      .catch((err) => {
        if (cancelledRef.current) return;
        setState({ data: null, status: 'error', error: errorMessage(err) });
      });

    return () => {
      cancelledRef.current = true;
    };
  }, [path, reloadKey]);

  return { ...state, reload };
}
