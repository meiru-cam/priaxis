import { describe, it, expect } from 'vitest';
import { migrateV15ToV16 } from '../../stores/migrations/v16-strip-game-metaphor';

const SYNTHETIC_V15_BLOB = {
  // ---- Real-world data (must be preserved) ----
  activeSeasons: [
    {
      id: 'season_1',
      name: 'Test Season',
      category: 'career',
      status: 'active',
      chapters: [
        { id: 'chap_1', seasonId: 'season_1', title: 'Test Chapter', status: 'active' },
      ],
    },
  ],
  seasonHistory: [],
  mainQuests: [
    { id: 'quest_1', title: 'Test Quest', status: 'active', seasonId: 'season_1' },
  ],
  archivedMainQuests: [],
  customTasks: [
    { id: 'task_1', name: 'Test Task', status: 'todo' },
  ],
  archivedTasks: [],
  habits: [
    {
      id: 'habit_1',
      name: 'Sleep before 23:00',
      category: 'life',
      frequencyType: 'daily',
      targetPerDay: 1,
      streak: 0,
      longestStreak: 0,
      totalCompletions: 0,
      completionHistory: { '2026-04-20': { count: 1, timestamps: ['2026-04-20T22:00:00Z'] } },
      active: true,
    },
  ],
  archivedHabits: [],
  weeklyGoals: [],
  archivedWeeklyGoals: [],
  rewardPool: [
    { id: 'rs_1', verb: 'eat', object: 'mango', sourceType: 'task', sourceId: 'task_1' },
  ],
  rewardActionLogs: [],
  dailyRewardText: 'drink milk tea',
  events: [],
  taskLogs: [],
  reviewDrafts: [],
  weeklyReviews: [],
  dailySuccessJournal: [],
  beliefSystem: { mode: 'default', profileBeliefs: [] },
  categories: ['career', 'life'],
  currentLocation: 'home',
  currentSeason: null,
  currentState: 'idle',
  energyHistory: [],
  eventMemories: [],
  resources: { energy: { current: 80 } },

  // ---- Game-metaphor fields (must be stripped) ----
  skills: {
    magician: { manifestation: { level: 1, xp: 0, maxXp: 100 } },
    systemBalancer: { discipline: { level: 1, xp: 0, maxXp: 100 } },
    observer: { awareness: { level: 1, xp: 0, maxXp: 100 } },
  },
  experience: 71,
  level: 2,
  currentTitle: 'Apprentice',
  unlockedTitles: ['Novice', 'Apprentice'],
  titleCatalog: { generated: [], earnedNames: [] },
  progressionConfig: { primarySkills: [] },
  loreProfile: {
    worldTheme: 'Reality Adventure',
    playerArchetype: 'Strategist',
    preferredTone: 'grounded',
    taboos: [],
    freeTextLore: '',
    version: 1,
  },
  orchestrationLog: [
    {
      id: 'orch_1',
      trigger: 'quest_completed',
      timestamp: '2026-04-19T23:32:09.052Z',
      proposals: [],
      autoActions: [],
      pendingConfirmations: [],
      rolledBack: false,
    },
  ],
  aiCache: { foo: 'bar' },
  aiAnalysisHistory: [{ id: 'a1' }],
  aiExamplePool: [],
  worldState: {
    epoch: 1,
    currentEpoch: { name: 'Steady Ascent', theme: 'Roots and reach', dominantValues: ['Deep Work'], dominantCategories: ['work'], startedAt: '2026-04-24T11:31:44Z' },
    factions: [{ id: 'f1', name: 'Faction', stance: 0, influence: 50 }],
    worldVariables: { momentum: 70, stability: 65, prosperity: 45 },
    activeWorldEvents: [{ id: 'we1', title: 'Milestone', severity: 'medium', startedAt: '2026-04-19T00:00:00Z' }],
    lastEvolutionAt: '2026-04-19T23:32:09.052Z',
  },
};

describe('migrateV15ToV16', () => {
  it('strips all removed top-level fields', () => {
    const out = migrateV15ToV16(SYNTHETIC_V15_BLOB);
    expect(out.skills).toBeUndefined();
    expect(out.experience).toBeUndefined();
    expect(out.level).toBeUndefined();
    expect(out.currentTitle).toBeUndefined();
    expect(out.unlockedTitles).toBeUndefined();
    expect(out.titleCatalog).toBeUndefined();
    expect(out.progressionConfig).toBeUndefined();
    expect(out.loreProfile).toBeUndefined();
    expect(out.orchestrationLog).toBeUndefined();
    expect(out.aiCache).toBeUndefined();
    expect(out.aiAnalysisHistory).toBeUndefined();
    expect(out.aiExamplePool).toBeUndefined();
  });

  it('strips worldState entirely (all fields removed)', () => {
    const out = migrateV15ToV16(SYNTHETIC_V15_BLOB);
    expect(out.worldState).toBeUndefined();
  });

  it('preserves seasons by id and chapter count', () => {
    const out = migrateV15ToV16(SYNTHETIC_V15_BLOB) as {
      activeSeasons?: Array<{ id: string; chapters?: unknown[] }>;
    };
    expect(out.activeSeasons).toHaveLength(1);
    expect(out.activeSeasons?.[0].id).toBe('season_1');
    expect(out.activeSeasons?.[0].chapters).toHaveLength(1);
  });

  it('preserves quests, tasks, habits, rewards, journal', () => {
    const out = migrateV15ToV16(SYNTHETIC_V15_BLOB) as Record<string, unknown[]>;
    expect(out.mainQuests).toHaveLength(1);
    expect(out.customTasks).toHaveLength(1);
    expect(out.habits).toHaveLength(1);
    expect(out.rewardPool).toHaveLength(1);
  });

  it('preserves habit completion history', () => {
    const out = migrateV15ToV16(SYNTHETIC_V15_BLOB) as {
      habits?: Array<{ completionHistory?: Record<string, unknown> }>;
    };
    const habit = out.habits?.[0];
    expect(habit?.completionHistory).toBeDefined();
    expect(Object.keys(habit?.completionHistory ?? {})).toContain('2026-04-20');
  });

  it('preserves beliefSystem (kept) but removes loreProfile (game flavor)', () => {
    const out = migrateV15ToV16(SYNTHETIC_V15_BLOB);
    expect(out.beliefSystem).toBeDefined();
    expect(out.loreProfile).toBeUndefined();
  });

  it('returns empty object on null/undefined/non-object input', () => {
    expect(migrateV15ToV16(null)).toEqual({});
    expect(migrateV15ToV16(undefined)).toEqual({});
    expect(migrateV15ToV16('string')).toEqual({});
    expect(migrateV15ToV16(42)).toEqual({});
  });

  it('does not mutate the input', () => {
    const input = JSON.parse(JSON.stringify(SYNTHETIC_V15_BLOB));
    migrateV15ToV16(input);
    expect(input.skills).toBeDefined();
    expect(input.worldState).toBeDefined();
    expect(input.worldState.epoch).toBe(1);
  });

  it('preserves worldState if it has unknown future fields', () => {
    const blob = {
      ...SYNTHETIC_V15_BLOB,
      worldState: { ...SYNTHETIC_V15_BLOB.worldState, futureField: 'keep me' },
    };
    const out = migrateV15ToV16(blob) as { worldState?: Record<string, unknown> };
    expect(out.worldState).toEqual({ futureField: 'keep me' });
  });
});
