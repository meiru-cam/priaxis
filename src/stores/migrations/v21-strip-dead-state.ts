/**
 * v21 migration: strip dead persisted fields.
 *
 * Removes fields that no consumer reads:
 *   - `worldState` (fictional epoch/factions/world-vars; AI-tool-only readers
 *     were also removed)
 *   - `dailyTasks` (legacy DailyCare 6-flag checklist; replaced by Habits)
 *   - `dailyCareCompleted` (paired with dailyTasks; same fate)
 *   - `rewardActionLogs` (write-only freeform log; rewardPool covers the
 *     same training-data purpose with richer structure)
 *
 * Preserves: lastReset (still drives the daily reset trigger), and every
 * other field in v20.
 *
 * Pure function, no side effects. Tests in src/__tests__/migrations/v21.test.ts.
 */

const REMOVED_FIELDS = [
  'worldState',
  'dailyTasks',
  'dailyCareCompleted',
  'rewardActionLogs',
] as const;

export function migrateV20ToV21(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object') {
    return {};
  }
  const next: Record<string, unknown> = { ...(input as Record<string, unknown>) };
  for (const field of REMOVED_FIELDS) {
    delete next[field];
  }
  return next;
}
