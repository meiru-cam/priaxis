import { describe, it, expect } from 'vitest';
import { migrateV23ToV24 } from '../../stores/migrations/v23b-reshape';

const flatV23 = {
  lastReset: '2026-05-20',
  customTasks: [{ id: 't1' }], archivedTasks: [{ id: 'a1' }],
  mainQuests: [{ id: 'q1' }], archivedMainQuests: [{ id: 'aq1' }],
  habits: [{ id: 'h1', completionHistory: {}, streak: 5, longestStreak: 9, totalCompletions: 12 }],
  archivedHabits: [{ id: 'ah1' }],
  taskLogs: [{ id: 'tl1' }],
  personalSkills: { registry: [{ name: 'X', totalXP: 99, createdAt: '2026-01-01' }] },
  beliefSystem: { mode: 'default', profileBeliefs: [] },
  loreProfile: { worldTheme: '', playerArchetype: '', taboos: [], preferredTone: 'grounded', freeTextLore: '', version: 1 },
  events: [{ id: 'e1' }], dailyCompletionSnapshots: { '2026-05-20': { date: '2026-05-20' } },
  rewardPool: [{ id: 'r1' }], dailyRewardText: 'hi', lastDailyRewardDate: '2026-05-20',
  activeSeasons: [{ id: 's1', status: 'active', experience: 50, level: 2 }, { id: 's2', status: 'completed', experience: 30, level: 1 }],
  seasonHistory: [{ id: 's0', status: 'completed', experience: 10, level: 1 }],
  categories: [{ id: 'career' }],
  restartWindows: [{ id: 'restart_jan_1' }], restartExecutionLog: [{ id: 'rl1' }],
  seasonArchivePacks: [{ id: 'p1' }], seasonLineage: [{ id: 'l1' }],
} as any;

describe('migrateV23ToV24 (flat → nested)', () => {
  const out = migrateV23ToV24(flatV23);
  it('nests entities (seasons = activeSeasons verbatim, NOT status-filtered)', () => {
    expect(out.entities.tasks).toEqual([{ id: 't1' }]);
    expect(out.entities.quests).toEqual([{ id: 'q1' }]);
    expect(out.entities.categories).toEqual([{ id: 'career' }]);
    expect(out.entities.seasons.map((s: any) => s.id)).toEqual(['s1', 's2']); // both, incl. completed
  });
  it('archive.seasons = seasonHistory (separate from working set)', () => {
    expect(out.archive.seasons.map((s: any) => s.id)).toEqual(['s0']);
    expect(out.archive.tasks).toEqual([{ id: 'a1' }]);
    expect(out.archive.quests).toEqual([{ id: 'aq1' }]);
    expect(out.archive.habits).toEqual([{ id: 'ah1' }]);
  });
  it('strips Season experience/level on both entities + archive seasons', () => {
    const all = [...out.entities.seasons, ...out.archive.seasons];
    expect(all.every((s: any) => !('experience' in s) && !('level' in s))).toBe(true);
  });
  it('nests recurring habits and strips streak caches', () => {
    expect(out.recurring.habits[0].id).toBe('h1');
    expect('streak' in out.recurring.habits[0]).toBe(false);
    expect('longestStreak' in out.recurring.habits[0]).toBe(false);
    expect('totalCompletions' in out.recurring.habits[0]).toBe(false);
    expect(out.recurring.habits[0].completionHistory).toEqual({});
  });
  it('nests profile and strips skill totalXP', () => {
    expect(out.profile.beliefs.mode).toBe('default');
    expect(out.profile.lore.version).toBe(1);
    expect('totalXP' in out.profile.skills.registry[0]).toBe(false);
    expect(out.profile.skills.registry[0].name).toBe('X');
  });
  it('nests execution, rewards, seasonRestart, system', () => {
    expect(out.execution.events).toEqual([{ id: 'e1' }]);
    expect(out.execution.dailySnapshots['2026-05-20'].date).toBe('2026-05-20');
    expect(out.rewards.pool).toEqual([{ id: 'r1' }]);
    expect(out.rewards.dailyText).toBe('hi');
    expect(out.rewards.lastDailyDate).toBe('2026-05-20');
    expect(out.seasonRestart.windows).toEqual([{ id: 'restart_jan_1' }]);
    expect(out.seasonRestart.log).toEqual([{ id: 'rl1' }]);
    expect(out.seasonRestart.archivePacks).toEqual([{ id: 'p1' }]);
    expect(out.seasonRestart.lineage).toEqual([{ id: 'l1' }]);
    expect(out.system.lastReset).toBe('2026-05-20');
    expect(out.system.version).toBe(24);
  });
  it('drops taskLogs entirely', () => {
    expect('taskLogs' in (out as any)).toBe(false);
  });
  it('handles missing/empty fields without throwing (fresh-install-ish blob)', () => {
    const minimal = migrateV23ToV24({ lastReset: '2026-01-01' } as any);
    expect(minimal.entities.tasks).toEqual([]);
    expect(minimal.archive.seasons).toEqual([]);
    expect(minimal.system.version).toBe(24);
  });
});
