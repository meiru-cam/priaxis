/**
 * v16 migration: strip the game-metaphor layer.
 *
 * Removes XP/level/title progression, skills system, world variables,
 * factions, world events, lore profile, orchestration log, and epoch
 * machinery from a persisted v15 blob. Preserves real-world data:
 * seasons, chapters, quests, tasks, habits, KG, rewardPool, journal.
 *
 * Pure function, no side effects, no imports of the values being
 * removed. Tests in src/__tests__/migrations/v16.test.ts.
 */

const REMOVED_TOP_LEVEL_FIELDS = [
  'skills',
  'experience',
  'level',
  'currentTitle',
  'unlockedTitles',
  'titleCatalog',
  'progressionConfig',
  'loreProfile',
  'orchestrationLog',
  'aiCache',
  'aiAnalysisHistory',
  'aiExamplePool',
] as const;

const REMOVED_WORLDSTATE_FIELDS = [
  'currentEpoch',
  'factions',
  'activeWorldEvents',
  'worldVariables',
  'epoch',
  'lastEvolutionAt',
] as const;

export function migrateV15ToV16(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object') {
    return {};
  }
  const next: Record<string, unknown> = { ...(input as Record<string, unknown>) };

  for (const field of REMOVED_TOP_LEVEL_FIELDS) {
    delete next[field];
  }

  if (next.worldState && typeof next.worldState === 'object') {
    const ws = { ...(next.worldState as Record<string, unknown>) };
    for (const field of REMOVED_WORLDSTATE_FIELDS) {
      delete ws[field];
    }
    if (Object.keys(ws).length === 0) {
      delete next.worldState;
    } else {
      next.worldState = ws;
    }
  }

  return next;
}
