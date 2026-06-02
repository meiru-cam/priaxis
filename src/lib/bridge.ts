// src/lib/bridge.ts — Shared bridge configuration
//
// Single source of truth for bridge URL, auth token, and headers.
// Used by: useBridgeSync, useBridgePatchListener, auto-review

export const BRIDGE_URL = `http://127.0.0.1:${import.meta.env.VITE_BRIDGE_PORT || 3002}`;
export const BRIDGE_TOKEN: string = import.meta.env.VITE_BRIDGE_TOKEN || '';

export function bridgeHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (BRIDGE_TOKEN) headers['x-bridge-token'] = BRIDGE_TOKEN;
  return headers;
}
