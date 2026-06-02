/**
 * v23b migration (reshape phase): flat GameData (persist v23) → nested AppState (persist v24).
 *
 * This is a PURE transform — it reads only the `old` blob and never mutates it.
 * It is NOT wired into the migration chain yet; that happens in v23b Task 17.
 *
 * Key decisions (O1, resolved in v23b design):
 *   - entities.seasons  = old.activeSeasons verbatim (mixed-status working set).
 *     Do NOT filter by status — updateSeason flips status in place without
 *     moving seasons out of activeSeasons.
 *   - archive.seasons   = old.seasonHistory (separate store; selectSeasonHistory
 *     reads here; selectAllSeasons concatenates both).
 *   - experience/level are dropped from every Season in both buckets (not
 *     recomputed); season progress is quest-based via getSeasonProgress.
 *   - Habit streak caches (streak, longestStreak, totalCompletions) are stripped;
 *     they are recomputed from completionHistory.
 *   - personalSkills.registry[].totalXP is stripped; recomputed from events.
 *   - taskLogs is dropped entirely; recomputed from tasks + archive.
 *   - profile.beliefs / profile.lore fall back to DEFAULT_BELIEF_SYSTEM /
 *     DEFAULT_LORE_PROFILE when the blob is missing those fields (fresh-install
 *     edge case). The return type is AppState — no casting needed because
 *     defaults satisfy the required fields.
 *
 * Tests: src/__tests__/migrations/v24.test.ts
 */

import type { AppState } from '../../types/app-state';
import {
  DEFAULT_BELIEF_SYSTEM,
  DEFAULT_LORE_PROFILE,
} from '../helpers/defaults';

type FlatV23 = Record<string, any>;

/** Delete the given keys from a shallow copy of `o`. */
const stripKeys = <T extends Record<string, any>>(o: T, keys: string[]): T => {
  const copy: Record<string, any> = { ...o };
  for (const k of keys) delete copy[k];
  return copy as T;
};

/** Strip experience + level from a Season object. */
const stripSeasonRpg = (s: any) => stripKeys(s, ['experience', 'level']);

/** Strip recomputable streak caches from a Habit object. */
const stripHabitCaches = (h: any) =>
  stripKeys(h, ['streak', 'longestStreak', 'totalCompletions']);

/** Strip recomputable totalXP from a PersonalSkillEntry object. */
const stripSkillXP = (e: any) => stripKeys(e, ['totalXP']);

/**
 * Pure flat-v23 → nested-v24 reshape.
 *
 * Reads only `old`; never mutates it. Does NOT bump any store version counter —
 * Task 17 handles the version bump and wiring.
 */
export function migrateV23ToV24(old: FlatV23): AppState {
  const rawSkills: { registry?: any[] } = old.personalSkills ?? { registry: [] };

  return {
    entities: {
      tasks: old.customTasks ?? [],
      quests: old.mainQuests ?? [],
      // Working set verbatim — mixed status (active/completed/archived/available).
      // O1: never filter by status here.
      seasons: (old.activeSeasons ?? []).map(stripSeasonRpg),
      categories: old.categories ?? [],
    },
    archive: {
      tasks: old.archivedTasks ?? [],
      quests: old.archivedMainQuests ?? [],
      habits: old.archivedHabits ?? [],
      // Separate historical bucket; distinct from entities.seasons.
      seasons: (old.seasonHistory ?? []).map(stripSeasonRpg),
    },
    recurring: {
      habits: (old.habits ?? []).map(stripHabitCaches),
    },
    seasonRestart: {
      windows: old.restartWindows ?? [],
      log: old.restartExecutionLog ?? [],
      archivePacks: old.seasonArchivePacks ?? [],
      lineage: old.seasonLineage ?? [],
    },
    profile: {
      skills: {
        ...rawSkills,
        registry: (rawSkills.registry ?? []).map(stripSkillXP),
      },
      // Use defaults for fresh-install blobs that lack these fields.
      beliefs: old.beliefSystem ?? DEFAULT_BELIEF_SYSTEM,
      lore: old.loreProfile ?? DEFAULT_LORE_PROFILE,
    },
    execution: {
      events: old.events ?? [],
      dailySnapshots: old.dailyCompletionSnapshots ?? {},
    },
    rewards: {
      pool: old.rewardPool ?? [],
      dailyText: old.dailyRewardText ?? '',
      lastDailyDate: old.lastDailyRewardDate,
      dailyThresholds: { creative: 1, maintenance: 2, habits: 1 },
    },
    system: {
      lastReset: old.lastReset,
      version: 24,
    },
    // taskLogs is intentionally omitted — it is dropped entirely and will be
    // recomputed from tasks + archive on demand.
  };
}
