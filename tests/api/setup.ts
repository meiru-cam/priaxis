/**
 * API Test Setup
 *
 * Checks if the MCP bridge is running on port 3002.
 * Sets a global flag `skipIfNoBridge` that tests can use with describe.skipIf().
 */

import fs from 'fs';
import path from 'path';

export let skipIfNoBridge = true;
export const BRIDGE_URL = 'http://localhost:3002';

/**
 * Gate for tests that make real LLM calls through the bridge's
 * `/ai/claude/query` route. Those are slow, cost real usage, and depend on the
 * bridge being able to reach the Anthropic API — so they're opt-in. Run them
 * with `RUN_AI_TESTS=1 npx vitest run --project api`. They also need the bridge
 * up, so call sites gate on `skipIfNoBridge || skipAiTests`.
 */
export const skipAiTests = process.env.RUN_AI_TESTS !== '1';

/** Read auth token from .env if available */
function readAuthToken(): string | undefined {
  try {
    const envPath = path.resolve(__dirname, '../../.env');
    const envContent = fs.readFileSync(envPath, 'utf-8');
    // The bridge authenticates on BRIDGE_TOKEN (see mcp-bridge.js); fall back
    // to VITE_BRIDGE_TOKEN to match the agents' resolution order.
    const match = envContent.match(/^(?:BRIDGE_TOKEN|VITE_BRIDGE_TOKEN)=(.+)$/m);
    return match?.[1]?.trim();
  } catch {
    return undefined;
  }
}

export const AUTH_TOKEN = readAuthToken();

export function bridgeHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (AUTH_TOKEN) {
    headers['x-bridge-token'] = AUTH_TOKEN;
  }
  return headers;
}

// Probe the bridge at module-eval time, not in beforeAll. As a setupFile this
// module is awaited before the test files are collected, so `skipIfNoBridge`
// is settled before `describe.skipIf(skipIfNoBridge)` reads it. Doing this in
// beforeAll runs too late — collection has already captured the initial `true`.
try {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);

  const response = await fetch(`${BRIDGE_URL}/api/game/overview`, {
    signal: controller.signal,
    headers: bridgeHeaders(),
  });

  clearTimeout(timeout);
  skipIfNoBridge = !response.ok;

  if (skipIfNoBridge) {
    console.warn(`[api-tests] Bridge responded with ${response.status} — skipping API tests`);
  } else {
    console.log('[api-tests] Bridge is available — running API tests');
  }
} catch {
  skipIfNoBridge = true;
  console.warn('[api-tests] Bridge not available on port 3002 — skipping API tests');
}
