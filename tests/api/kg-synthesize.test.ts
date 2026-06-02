// tests/api/kg-synthesize.test.ts
import { describe, it, expect } from 'vitest';
import { skipIfNoBridge, BRIDGE_URL, bridgeHeaders } from './setup';

describe.skipIf(skipIfNoBridge)('POST /api/game/kg/synthesize', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const res = await fetch(`${BRIDGE_URL}/api/game/kg/synthesize`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ k: 3, weeks: 4 }),
    });
    expect(res.status).toBe(401);
  });

  it('returns proposed array and degraded boolean for an authed request', async () => {
    const res = await fetch(`${BRIDGE_URL}/api/game/kg/synthesize`, {
      method: 'POST', headers: bridgeHeaders(),
      body: JSON.stringify({ k: 3, weeks: 4 }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.proposed)).toBe(true);
    expect(typeof data.degraded).toBe('boolean');
  });
});
