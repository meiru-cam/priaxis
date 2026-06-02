import { describe, it, expect } from 'vitest';
import { migrateV20ToV21 } from '../../stores/migrations/v21-strip-dead-state';

const SYNTHETIC_V20_BLOB = {
  // ---- Real-world data (must be preserved) ----
  activeSeasons: [{ id: 'season_1', name: 'Test Season', status: 'active' }],
  mainQuests: [{ id: 'quest_1', title: 'Test Quest', status: 'active' }],
  customTasks: [{ id: 'task_1', name: 'Test Task', status: 'todo' }],
  habits: [{ id: 'habit_1', name: 'Sleep early', active: true }],
  rewardPool: [
    { id: 'rs_1', verb: 'eat', object: 'mango', sourceType: 'task', sourceId: 'task_1' },
  ],
  lastReset: 'Mon May 15 2026',
  beliefSystem: { mode: 'default', profileBeliefs: [] },
  loreProfile: { worldTheme: 'Reality Adventure', playerArchetype: 'Builder', taboos: [], preferredTone: 'grounded', freeTextLore: '', version: 1 },
  personalSkills: { registry: [], legacyArchived: true },
  resources: { energy: { current: 80 } },
  pomodoro: { completedToday: 0 },
  dailyCompletionSnapshots: {},

  // ---- Dead fields (must be stripped) ----
  worldState: {
    epoch: 1,
    factions: [{ id: 'guild_builders', name: 'Builders Guild', stance: 20, influence: 55 }],
    worldVariables: { stability: 60, momentum: 50, prosperity: 45 },
    activeWorldEvents: [],
    lastEvolutionAt: '2026-05-15T00:00:00Z',
  },
  dailyTasks: { shutdown: false, laugh: false, vision: false, walk: false, signal: false, log: false },
  dailyCareCompleted: false,
  rewardActionLogs: [{ id: 'log_1', text: 'snack', timestamp: '2026-05-15T00:00:00Z' }],
};

describe('migrateV20ToV21', () => {
  it('strips worldState', () => {
    const result = migrateV20ToV21(SYNTHETIC_V20_BLOB);
    expect(result).not.toHaveProperty('worldState');
  });

  it('strips dailyTasks', () => {
    const result = migrateV20ToV21(SYNTHETIC_V20_BLOB);
    expect(result).not.toHaveProperty('dailyTasks');
  });

  it('strips dailyCareCompleted', () => {
    const result = migrateV20ToV21(SYNTHETIC_V20_BLOB);
    expect(result).not.toHaveProperty('dailyCareCompleted');
  });

  it('strips rewardActionLogs', () => {
    const result = migrateV20ToV21(SYNTHETIC_V20_BLOB);
    expect(result).not.toHaveProperty('rewardActionLogs');
  });

  it('preserves real-world data (seasons, quests, tasks, habits, rewardPool, lastReset)', () => {
    const result = migrateV20ToV21(SYNTHETIC_V20_BLOB);
    expect(result.activeSeasons).toEqual(SYNTHETIC_V20_BLOB.activeSeasons);
    expect(result.mainQuests).toEqual(SYNTHETIC_V20_BLOB.mainQuests);
    expect(result.customTasks).toEqual(SYNTHETIC_V20_BLOB.customTasks);
    expect(result.habits).toEqual(SYNTHETIC_V20_BLOB.habits);
    expect(result.rewardPool).toEqual(SYNTHETIC_V20_BLOB.rewardPool);
    expect(result.lastReset).toBe('Mon May 15 2026');
  });

  it('preserves the active subsystems (beliefSystem, loreProfile, personalSkills)', () => {
    const result = migrateV20ToV21(SYNTHETIC_V20_BLOB);
    expect(result.beliefSystem).toEqual(SYNTHETIC_V20_BLOB.beliefSystem);
    expect(result.loreProfile).toEqual(SYNTHETIC_V20_BLOB.loreProfile);
    expect(result.personalSkills).toEqual(SYNTHETIC_V20_BLOB.personalSkills);
  });

  it('is idempotent (running twice produces the same result)', () => {
    const once = migrateV20ToV21(SYNTHETIC_V20_BLOB);
    const twice = migrateV20ToV21(once);
    expect(twice).toEqual(once);
  });

  it('handles a blob missing the dead fields (no throw)', () => {
    const clean = { activeSeasons: [], mainQuests: [], lastReset: 'today' };
    expect(() => migrateV20ToV21(clean)).not.toThrow();
    const result = migrateV20ToV21(clean);
    expect(result).toEqual(clean);
  });

  it('handles non-object input', () => {
    expect(migrateV20ToV21(null)).toEqual({});
    expect(migrateV20ToV21(undefined)).toEqual({});
    expect(migrateV20ToV21('not an object')).toEqual({});
  });
});
