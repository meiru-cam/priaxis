// src/lib/ai/provider-proxy.ts
//
// Claude-only AI proxy. Routes queries through the MCP bridge, which is
// backed by @anthropic-ai/claude-agent-sdk and uses the user's Claude
// subscription — no client-side API key.

import { BRIDGE_TOKEN } from '../bridge';

export const CLAUDE_MODEL = import.meta.env.VITE_CLAUDE_MODEL || 'sonnet';

async function postJson<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(BRIDGE_TOKEN ? { 'x-bridge-token': BRIDGE_TOKEN } : {}),
    },
    body: JSON.stringify(payload),
  });

  const raw = await response.text();
  let data: Record<string, unknown> = {};
  try {
    data = raw ? JSON.parse(raw) as Record<string, unknown> : {};
  } catch {
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText} (${path})`);
    }
    throw new Error('Invalid JSON response from AI proxy');
  }
  if (!response.ok) {
    const detail = (data && typeof data.error === 'string' ? data.error : response.statusText) || 'AI proxy request failed';
    throw new Error(`HTTP ${response.status} ${detail} (${path})`);
  }
  return data as T;
}

export interface ClaudeQueryRequest {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  systemPrompt?: string;
  model?: string;
  tools?: string[] | false;
  maxTurns?: number;
}

export interface ClaudeQueryResponse {
  text: string;
  toolCalls: Array<{ name: string; args: Record<string, unknown> }>;
  costUsd?: number;
  durationMs: number;
  sessionId?: string;
}

/**
 * Send a query to Claude via the Agent SDK endpoint on the bridge.
 * Uses the user's existing Claude subscription — no separate API key needed.
 */
export async function proxyClaudeQuery(payload: ClaudeQueryRequest): Promise<ClaudeQueryResponse> {
  return postJson<ClaudeQueryResponse>('/mcp/ai/claude/query', payload as unknown as Record<string, unknown>);
}
