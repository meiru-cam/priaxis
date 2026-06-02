import { describe, it, expect } from 'vitest';
import {
  getEffectiveSeasonStatus,
  getEffectiveQuestStatus,
  getQuestLockReason,
} from '../lib/hierarchy-status';
import type { Season, MainQuest } from '../types/task';

const NOW = new Date('2026-05-11T12:00:00');

function makeSeason(overrides: Partial<Season> = {}): Season {
  return {
    id: 's1',
    name: 'Test Season',
    description: '',
    category: 'health',
    values: ['health'],
    status: 'active',
    startDate: '2026-01-01',
    level: 1,
    experience: 0,
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  } as Season;
}

function makeQuest(overrides: Partial<MainQuest> = {}): MainQuest {
  return {
    id: 'q1',
    title: 'Test Quest',
    status: 'active',
    progress: 0,
    important: false,
    progressType: 'percentage',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  } as MainQuest;
}

describe('getEffectiveSeasonStatus', () => {
  it('returns locked when startDate is in the future', () => {
    const s = makeSeason({ startDate: '2026-06-01' });
    expect(getEffectiveSeasonStatus(s, NOW)).toBe('locked');
  });

  it('returns active when startDate is in the past', () => {
    const s = makeSeason({ startDate: '2026-01-01' });
    expect(getEffectiveSeasonStatus(s, NOW)).toBe('active');
  });

  it('returns completed regardless of startDate', () => {
    const s = makeSeason({ startDate: '2026-06-01', status: 'completed' });
    expect(getEffectiveSeasonStatus(s, NOW)).toBe('completed');
  });
});

describe('getEffectiveQuestStatus cascade', () => {
  it('locks a quest when its parent season is locked, regardless of unlockTime', () => {
    const season = makeSeason({ id: 's1', startDate: '2026-06-01' });
    const quest = makeQuest({ seasonId: 's1', unlockTime: '2026-01-01' });
    expect(getEffectiveQuestStatus(quest, [season], NOW)).toBe('locked');
  });

  it('locks a quest when its own unlockTime is in the future and parent season is active', () => {
    const season = makeSeason({ id: 's1', startDate: '2026-01-01' });
    const quest = makeQuest({ seasonId: 's1', unlockTime: '2026-06-01' });
    expect(getEffectiveQuestStatus(quest, [season], NOW)).toBe('locked');
  });

  it('is active when nothing is in the future', () => {
    const season = makeSeason({ id: 's1', startDate: '2026-01-01' });
    const quest = makeQuest({ seasonId: 's1', unlockTime: '2026-01-01' });
    expect(getEffectiveQuestStatus(quest, [season], NOW)).toBe('active');
  });
});

describe('getQuestLockReason', () => {
  it('returns null for an unlocked quest', () => {
    const season = makeSeason({ id: 's1', startDate: '2026-01-01' });
    const quest = makeQuest({ seasonId: 's1' });
    expect(getQuestLockReason(quest, [season], NOW)).toBeNull();
  });

  it('returns kind=season when the parent season is locked, even if unlockTime is also in the future', () => {
    const season = makeSeason({ id: 's1', startDate: '2026-06-01' });
    const quest = makeQuest({ seasonId: 's1', unlockTime: '2026-07-01' });
    expect(getQuestLockReason(quest, [season], NOW)).toEqual({
      kind: 'season',
      seasonStartDate: '2026-06-01',
      seasonId: 's1',
    });
  });

  it('returns kind=self when only the quest unlockTime is in the future', () => {
    const season = makeSeason({ id: 's1', startDate: '2026-01-01' });
    const quest = makeQuest({ seasonId: 's1', unlockTime: '2026-06-01' });
    expect(getQuestLockReason(quest, [season], NOW)).toEqual({
      kind: 'self',
      unlockTime: '2026-06-01',
    });
  });

  it('returns null when locked status is set but no future date is found (defensive)', () => {
    const quest = makeQuest({ status: 'active' });
    expect(getQuestLockReason(quest, [], NOW)).toBeNull();
  });
});
