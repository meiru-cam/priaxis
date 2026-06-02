import { describe, it, expect } from 'vitest';
import { createTestGameStore } from './helpers/create-test-store';
import { getDataStats } from '../services/data-export';

describe('v23a — dead init-only fields removed', () => {
  it('store carries none of the dead aggregates', () => {
    const { store } = createTestGameStore({ persist: false });
    const s = store.getState() as unknown as Record<string, unknown>;
    for (const f of [
      'orchestrationLog', 'eventMemories', 'aiAnalysisHistory', 'energyHistory',
      'savedRewards', 'questionnaires', 'progressLog', 'transmigration',
      'currentSeason', 'pomodoro', 'journals', 'monitor',
    ]) {
      expect(s).not.toHaveProperty(f);
    }
  });

  it('getDataStats.totalXP derives from skill.xp.v2 events, not registry cache', () => {
    const makeSkillXPEvent = (id: string, skill: string, xp: number) => ({
      id, type: 'skill.xp.v2' as const,
      timestamp: '2026-05-20T10:00:00.000Z',
      entity: { type: 'task' as const, id: 'task-1', name: '' },
      details: { skill, xp },
      relations: { causes: [], causedBy: [], subevents: [], parentEvent: null, before: [], after: [], concurrent: [] },
      analysis: null,
    });
    const stats = getDataStats({
      entities: { tasks: [], quests: [], seasons: [], categories: [] },
      archive: { tasks: [], quests: [], habits: [], seasons: [] },
      recurring: { habits: [] },
      execution: {
        events: [
          makeSkillXPEvent('e1', 'A', 12),
          makeSkillXPEvent('e2', 'B', 8),
        ],
        dailySnapshots: {},
      },
      rewards: { pool: [], dailyText: '', lastDailyDate: undefined },
      profile: { skills: { registry: [] }, beliefs: {} as never, lore: {} as never },
      seasonRestart: { windows: [], log: [], archivePacks: [], lineage: [] },
      system: { lastReset: '', version: 24 },
    } as never);
    expect(stats.totalXP).toBe(20);
  });
});
