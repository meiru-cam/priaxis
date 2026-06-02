import { describe, it, expect } from 'vitest';
import { migrateV22ToV23 } from '../../stores/migrations/v23-strip';
import { migrateGameState } from '../../stores/migrate-game-state';

describe('migrateV22ToV23 — strip dead/RPG/title/weekly fields', () => {
  it('removes every dead field but preserves survivors', () => {
    const input = {
      // survivors
      customTasks: [{ id: 't1' }],
      mainQuests: [{ id: 'q1' }],
      activeSeasons: [{ id: 's1' }],
      habits: [{ id: 'h1' }],
      personalSkills: { registry: [{ name: 'X', totalXP: 5, createdAt: 'x' }] },
      beliefSystem: { mode: 'default', profileBeliefs: [] },
      loreProfile: { worldTheme: '' },
      rewardPool: [{ id: 'r1' }],
      dailyCompletionSnapshots: {},
      events: [{ id: 'e1' }],
      lastReset: '2026-05-20',
      taskLogs: [{ type: 'complete' }], // deferred to v23b — must survive v23a
      // dead — must be gone
      stats: { life: 75 }, level: 3, experience: 99,
      skills: { magician: {} }, progressionConfig: {},
      currentTitle: 'newbie', unlockedTitles: ['newbie'], titleCatalog: { generatedTitles: [] },
      orchestrationLog: [{ id: 'o1' }],
      weeklyGoals: [{ id: 'w1' }], archivedWeeklyGoals: [],
      resources: { time: { total: 0 }, energy: { current: 80 } }, resourceLogs: [{ id: 'rl' }],
      energyHistory: [], eventMemories: { summaries: [] }, aiAnalysisHistory: [],
      savedRewards: { quotes: [] }, questionnaires: { history: [] }, progressLog: [],
      transmigration: { permanentTitles: [] }, currentSeason: null,
      pomodoro: { totalCompleted: 0 }, journals: [], monitor: { enabled: true },
    };

    const out = migrateV22ToV23(input);

    // survivors
    expect(out.customTasks).toEqual([{ id: 't1' }]);
    expect(out.personalSkills).toEqual({ registry: [{ name: 'X', totalXP: 5, createdAt: 'x' }] });
    expect(out.beliefSystem).toBeDefined();
    expect(out.taskLogs).toBeDefined(); // v23b territory

    for (const dead of [
      'stats', 'level', 'experience', 'skills', 'progressionConfig',
      'currentTitle', 'unlockedTitles', 'titleCatalog', 'orchestrationLog',
      'weeklyGoals', 'archivedWeeklyGoals', 'resources', 'resourceLogs', 'energyHistory',
      'eventMemories', 'aiAnalysisHistory', 'savedRewards', 'questionnaires', 'progressLog',
      'transmigration', 'currentSeason', 'pomodoro', 'journals', 'monitor',
    ]) {
      expect(out).not.toHaveProperty(dead);
    }
  });

  it('is a no-op on an already-stripped blob (idempotent)', () => {
    const clean = { customTasks: [], personalSkills: { registry: [] } };
    expect(migrateV22ToV23(clean)).toEqual(clean);
  });
});

describe('migrateGameState — v23 end to end', () => {
  it('strips dead fields when migrating a v22 blob', () => {
    const v22Blob = {
      customTasks: [], mainQuests: [], activeSeasons: [], habits: [],
      personalSkills: { registry: [] }, beliefSystem: { mode: 'default', profileBeliefs: [] },
      rewardPool: [], events: [], lastReset: '2026-05-20',
      stats: { life: 75 }, level: 1, experience: 0, skills: {},
      weeklyGoals: [], resources: { time: { total: 0 }, energy: { current: 80 } },
      titleCatalog: { generatedTitles: [], unlockHistory: [] }, currentTitle: 'newbie', unlockedTitles: [],
    } as unknown;
    // migrateGameState now runs the full chain through v24 (v23b nested reshape),
    // so the output is the nested AppState shape. Dead fields are still stripped;
    // surviving data moves into nested clusters. taskLogs is dropped at v24.
    const out = migrateGameState(v22Blob, 22) as Record<string, any>;
    expect(out).not.toHaveProperty('stats');
    expect(out).not.toHaveProperty('weeklyGoals');
    expect(out).not.toHaveProperty('resources');
    expect(out).not.toHaveProperty('titleCatalog');
    expect(out).not.toHaveProperty('taskLogs');
    expect(out.entities.tasks).toBeDefined();
    expect(out.profile.beliefs).toBeDefined();
  });
});
