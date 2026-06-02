import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchDailyAffirmation } from '../features/daily/hooks/useDailyAffirmation';

describe('fetchDailyAffirmation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the parsed payload on 200 OK', async () => {
    const mockData = {
      date: '2026-05-07',
      text: 'I love every cell of my body.',
      source: 'louisehay.com',
      fromFallback: false,
    };
    vi.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(mockData), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(fetchDailyAffirmation()).resolves.toEqual(mockData);
  });

  it('throws on non-OK response', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(new Response('boom', { status: 500 }));
    await expect(fetchDailyAffirmation()).rejects.toThrow('HTTP 500');
  });

  it('propagates network errors', async () => {
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network down'));
    await expect(fetchDailyAffirmation()).rejects.toThrow('network down');
  });
});
