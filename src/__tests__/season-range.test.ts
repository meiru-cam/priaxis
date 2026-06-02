// src/__tests__/season-range.test.ts
//
// Canonical Season → { start, end, ended } accessor. Resolves the QuarterPane
// T15 TODO around legacy `startedAt`/`endedAt` field names: the canonical
// type only carries `startDate / endDate / completedAt`.
import { describe, it, expect } from 'vitest';
import { getSeasonRange } from '../lib/season-range';
import type { Season } from '../types/task';

function makeSeason(overrides: Partial<Season>): Season {
  return {
    id: 's1',
    name: 'Test',
    category: 'career',
    values: ['career'],
    startDate: '2026-01-01',
    status: 'active',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('getSeasonRange', () => {
  it('parses startDate into start as a Date', () => {
    const s = makeSeason({ startDate: '2026-03-15' });
    const range = getSeasonRange(s);
    expect(range.start.getUTCFullYear()).toBe(2026);
    expect(range.start.getUTCMonth()).toBe(2); // March = 2
    expect(range.start.getUTCDate()).toBe(15);
  });

  it('returns end=null and ended=false when neither endDate nor completedAt is set', () => {
    const s = makeSeason({});
    const range = getSeasonRange(s);
    expect(range.end).toBeNull();
    expect(range.ended).toBe(false);
  });

  it('uses endDate when present', () => {
    const s = makeSeason({ endDate: '2026-06-30' });
    const range = getSeasonRange(s);
    expect(range.ended).toBe(true);
    expect(range.end?.getUTCMonth()).toBe(5); // June = 5
    expect(range.end?.getUTCDate()).toBe(30);
  });

  it('falls back to completedAt when endDate is missing', () => {
    const s = makeSeason({ completedAt: '2026-04-20T12:34:56Z' });
    const range = getSeasonRange(s);
    expect(range.ended).toBe(true);
    expect(range.end?.toISOString()).toBe('2026-04-20T12:34:56.000Z');
  });

  it('prefers endDate over completedAt when both are present', () => {
    const s = makeSeason({
      endDate: '2026-06-30',
      completedAt: '2026-07-15T00:00:00Z',
    });
    const range = getSeasonRange(s);
    expect(range.end?.getUTCMonth()).toBe(5); // endDate (June) wins
    expect(range.end?.getUTCDate()).toBe(30);
  });
});
