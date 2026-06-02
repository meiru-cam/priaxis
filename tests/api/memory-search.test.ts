// tests/api/memory-search.test.ts
import { describe, it, expect } from 'vitest';
import { skipIfNoBridge, BRIDGE_URL, bridgeHeaders } from './setup';

describe.skipIf(skipIfNoBridge)('POST /api/game/memory/search', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const res = await fetch(`${BRIDGE_URL}/api/game/memory/search`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'x' }),
    });
    expect(res.status).toBe(401);
  });

  it('returns a results array (possibly degraded) for an authed query', async () => {
    const res = await fetch(`${BRIDGE_URL}/api/game/memory/search`, {
      method: 'POST', headers: bridgeHeaders(),
      body: JSON.stringify({ query: 'weekly review', filters: { period: 'weekly' }, k: 3 }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.results)).toBe(true);
    expect(typeof data.degraded).toBe('boolean');
    if (data.results.length) {
      expect(data.results[0]).toHaveProperty('id');
      expect(data.results[0]).toHaveProperty('situationText');
    }
  });

  it('400s when query is missing', async () => {
    const res = await fetch(`${BRIDGE_URL}/api/game/memory/search`, {
      method: 'POST', headers: bridgeHeaders(), body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });
});
