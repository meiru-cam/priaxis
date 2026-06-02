import { describe, it, expect } from 'vitest';
import { getSeasonProgress } from '../lib/season-progress';
import type { Season, MainQuest } from '../types/task';

const season: Season = {
  id: 's1', name: 'x', category: 'career', values: ['career'],
  startDate: '2026-01-01', status: 'active',
  createdAt: '2026-01-01T00:00:00Z',
};

function quest(id: string, seasonId: string, progress: number): MainQuest {
  return {
    id, title: id, seasonId, status: 'active', progress,
    important: false, progressType: 'percentage',
    createdAt: '2026-01-01T00:00:00Z',
  };
}

describe('getSeasonProgress', () => {
  it('returns 0 when no quests', () => {
    expect(getSeasonProgress(season, [])).toBe(0);
  });

  it('ignores quests from other seasons', () => {
    expect(getSeasonProgress(season, [quest('q1', 'OTHER', 100)])).toBe(0);
  });

  it('averages progress across linked quests', () => {
    expect(getSeasonProgress(season, [
      quest('q1', 's1', 60),
      quest('q2', 's1', 40),
    ])).toBe(50);
  });

  it('rounds to nearest integer', () => {
    expect(getSeasonProgress(season, [
      quest('q1', 's1', 50),
      quest('q2', 's1', 51),
      quest('q3', 's1', 51),
    ])).toBe(51);
  });

  it('treats 0 progress as 0', () => {
    expect(getSeasonProgress(season, [quest('q', 's1', 0)])).toBe(0);
  });
});
