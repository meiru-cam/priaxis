// scripts/shared/bridge-client.ts
//
// Shared bridge HTTP client for all scripts. Centralizes URL construction,
// auth token handling, and typed endpoint wrappers.
//
// The MCP bridge runs on port 3002 by default (configurable via BRIDGE_PORT
// env var). Auth is via x-bridge-token header (BRIDGE_TOKEN env var).

import type { ScriptKGNode, LoreProfile } from './types.ts';

/** Bridge base URL, constructed from BRIDGE_PORT env var (default 3002). */
export const BRIDGE_URL = `http://127.0.0.1:${process.env.BRIDGE_PORT || 3002}`;

/** Bridge auth token from env. Empty string if not set. */
export const BRIDGE_TOKEN = process.env.BRIDGE_TOKEN || '';

/**
 * Low-level bridge fetch with auth headers.
 * All script-side bridge calls should go through this function.
 */
export async function bridgeFetch(path: string, init?: RequestInit): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(BRIDGE_TOKEN && { 'x-bridge-token': BRIDGE_TOKEN }),
  };
  return fetch(`${BRIDGE_URL}${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string>) },
  });
}

// ---------------------------------------------------------------------------
// Typed endpoint wrappers
// ---------------------------------------------------------------------------

/**
 * Fetches raw KG nodes from the bridge, mapped to ScriptKGNode[].
 * Returns empty array if KG state is unavailable.
 */
export async function fetchKGNodes(): Promise<ScriptKGNode[]> {
  const res = await bridgeFetch('/api/kg/state');
  if (!res.ok) return [];
  const data = (await res.json()) as { state?: { nodes?: Record<string, unknown>[] } };
  const nodes = data.state?.nodes ?? [];
  return nodes.map((n) => ({
    id: String(n.id ?? ''),
    type: String(n.type ?? ''),
    label: String(n.label ?? ''),
    confidence: Number(n.confidence ?? 0),
    status: String(n.status ?? ''),
  }));
}

/**
 * Fetches the game overview as a raw JSON object.
 * Returns null if the bridge is unavailable.
 */
export async function fetchGameOverview<T = Record<string, unknown>>(): Promise<T | null> {
  const res = await bridgeFetch('/api/game/overview');
  if (!res.ok) return null;
  return (await res.json()) as T;
}

/** Default lore profile used when the bridge is unavailable. */
const DEFAULT_LORE_PROFILE: LoreProfile = {
  worldTheme: '',
  playerArchetype: '',
  taboos: [],
  preferredTone: 'grounded',
  freeTextLore: '',
  version: 1,
};

/**
 * Fetches the lore profile from game overview.
 * Returns a default grounded profile if unavailable.
 */
export async function fetchLoreProfile(): Promise<LoreProfile> {
  const overview = await fetchGameOverview<{ loreProfile?: LoreProfile }>();
  return overview?.loreProfile ?? DEFAULT_LORE_PROFILE;
}
