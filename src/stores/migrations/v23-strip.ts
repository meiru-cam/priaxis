/**
 * v23 migration (v23a — strip phase): remove dead, dead-feature, and
 * retired-RPG fields that no consumer reads. Keeps the flat GameData shape;
 * the flat→nested reshape is v23b.
 *
 * Deferred to v23b (NOT removed here — they have live readers needing a
 * recompute replacement): taskLogs, Habit streak caches,
 * personalSkills.registry[].totalXP, Season.experience/level.
 *
 * Pure function, no side effects. Tests in src/__tests__/migrations/v23.test.ts.
 */
const REMOVED_FIELDS = [
  // retired RPG aggregate
  'stats', 'level', 'experience', 'skills', 'progressionConfig',
  // title system (dead-feature, no UI)
  'currentTitle', 'unlockedTitles', 'titleCatalog', 'orchestrationLog',
  // WeeklyGoals (dead-feature)
  'weeklyGoals', 'archivedWeeklyGoals',
  // resources / energy (closed write-loop, no UI surface)
  'resources', 'resourceLogs', 'energyHistory',
  // dead init-only
  'eventMemories', 'aiAnalysisHistory', 'savedRewards', 'questionnaires',
  'progressLog', 'transmigration', 'currentSeason',
  // GameData duplicates (canonical lives in pomodoro/journal/planner stores)
  'pomodoro', 'journals', 'monitor',
] as const;

export function migrateV22ToV23(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object') return {};
  const next: Record<string, unknown> = { ...(input as Record<string, unknown>) };
  for (const field of REMOVED_FIELDS) {
    delete next[field];
  }
  return next;
}
