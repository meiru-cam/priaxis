/**
 * derive-habit-stats.ts
 *
 * Pure, read-time computation of a habit's aggregate stats (streak,
 * longestStreak, totalCompletions) from its completionHistory.
 *
 * ── CANONICAL SEMANTICS ───────────────────────────────────────────────────
 *
 * totalCompletions
 *   Counts DISTINCT completed days (history entries whose count > 0), matching
 *   the normalization formula in backfillHabit (habit-slice.ts ~line 357).
 *   This is NOT the per-check-in increment used by the legacy checkInHabit
 *   cache writer (`h.totalCompletions + 1`).
 *   For targetPerDay > 1 habits, a day with two check-ins counts as 1 here
 *   but as 2 in the stale cache. That divergence is intentional — the
 *   distinct-day count is the canonical truth once the cache is removed.
 *
 * longestStreak
 *   Purely derived from completionHistory (no persisted ratchet). checkInHabit
 *   applies a Math.max() ratchet against the stored longestStreak so the cached
 *   field can exceed what history alone would produce after a backfill-off
 *   deletion. Once the cache is removed (v23b Task 17), history is the only
 *   possible source of truth and the ratchet disappears automatically.
 *
 * ── ALGORITHM ─────────────────────────────────────────────────────────────
 *
 *  - Daily streak: walks backward from `today` day-by-day while count > 0.
 *    NO yesterday grace — streak is 0 if today is not yet checked in.
 *  - Weekly streak: walks backward week-by-week from the Sun-start week that
 *    contains `today`. Breaks as soon as a week misses the target count.
 *  - longestStreak: longest consecutive day-run (daily) or week-run (weekly)
 *    found across the full history.
 *  - totalCompletions: number of history entries whose count > 0 (one entry
 *    per calendar date; multiple check-ins on the same day still count as 1).
 *
 * Parity: habit-slice.ts exports computeStreaksForHabit (streak/longestStreak)
 * and computeTotalCompletions (totalCompletions) as the canonical normalizer
 * functions. Tests in derive-habit-stats.test.ts assert functional equality
 * against those exports for both daily and weekly fixtures.
 */

import type { Habit, HabitCompletionEntry } from '../../types/task';

// ---------- types ----------

export type HabitShape = Pick<
  Habit,
  'frequencyType' | 'daysOfWeek' | 'targetDaysPerWeek'
>;

export interface HabitStats {
  streak: number;
  longestStreak: number;
  totalCompletions: number;
}

type CompletionHistory = Record<string, HabitCompletionEntry>;

// ---------- internal date helpers (mirrors habit-slice.ts) ----------

function dateFromKey(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}

function shiftDayKey(key: string, deltaDays: number): string {
  const d = dateFromKey(key);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

/** Week boundaries: Sunday=0…Saturday=6. Key is the Sunday of the week. */
function weekStartKey(key: string): string {
  const d = dateFromKey(key);
  const dow = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

function countCheckinsInWeek(history: CompletionHistory, weekStart: string): number {
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const dayKey = shiftDayKey(weekStart, i);
    if ((history[dayKey]?.count ?? 0) > 0) count++;
  }
  return count;
}

function resolveWeeklyTarget(habit: HabitShape): number {
  if (Array.isArray(habit.daysOfWeek) && habit.daysOfWeek.length > 0) {
    return habit.daysOfWeek.length;
  }
  if (typeof habit.targetDaysPerWeek === 'number' && habit.targetDaysPerWeek > 0) {
    return habit.targetDaysPerWeek;
  }
  return 1;
}

// ---------- streak helpers (mirrors habit-slice.ts exactly) ----------

/**
 * Daily streak: walks backward day-by-day from `today` while count > 0.
 * Streak is 0 if today is not hit (no yesterday grace).
 */
function computeDailyStreak(history: CompletionHistory, today: string): number {
  let streak = 0;
  let cursor = today;
  while ((history[cursor]?.count ?? 0) > 0) {
    streak++;
    cursor = shiftDayKey(cursor, -1);
  }
  return streak;
}

/**
 * Weekly streak: walks backward week-by-week from the week of `today`.
 * Breaks as soon as a week's check-in count is below `target`.
 */
function computeWeeklyStreak(
  history: CompletionHistory,
  today: string,
  target: number,
): number {
  let streak = 0;
  let cursor = weekStartKey(today);
  while (true) {
    if (countCheckinsInWeek(history, cursor) >= target) {
      streak++;
      cursor = shiftDayKey(cursor, -7);
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Longest consecutive run: for daily habits = longest consecutive day chain;
 * for weekly habits = longest run of consecutive weeks meeting target.
 */
function computeLongestStreak(
  history: CompletionHistory,
  frequencyType: Habit['frequencyType'],
  target: number,
): number {
  const days = Object.entries(history)
    .filter(([, e]) => (e?.count ?? 0) > 0)
    .map(([d]) => d)
    .sort();

  if (days.length === 0) return 0;

  if (frequencyType === 'daily') {
    let longest = 1;
    let current = 1;
    for (let i = 1; i < days.length; i++) {
      const prev = dateFromKey(days[i - 1]);
      const next = dateFromKey(days[i]);
      const diff = Math.round((next.getTime() - prev.getTime()) / (24 * 60 * 60 * 1000));
      if (diff === 1) {
        current++;
        longest = Math.max(longest, current);
      } else {
        current = 1;
      }
    }
    return longest;
  }

  // Weekly: scan all weeks from the first check-in week to the last.
  const firstWeek = weekStartKey(days[0]);
  const lastWeek = weekStartKey(days[days.length - 1]);
  let longest = 0;
  let current = 0;
  let cursor = firstWeek;
  while (cursor <= lastWeek) {
    if (countCheckinsInWeek(history, cursor) >= target) {
      current++;
      longest = Math.max(longest, current);
    } else {
      current = 0;
    }
    cursor = shiftDayKey(cursor, 7);
  }
  return longest;
}

// ---------- public API ----------

/**
 * Derive streak, longestStreak, and totalCompletions from a habit's
 * completionHistory. Equivalent to what the store writer caches, so this
 * can be used as a drop-in replacement anywhere the cached fields are read.
 *
 * @param habit       Subset of Habit fields needed to decide frequency rules.
 * @param history     The habit's completionHistory (YYYY-MM-DD → entry).
 * @param today       The current date key (YYYY-MM-DD). Defaults to today
 *                    in local time, matching toDateKey(new Date()) used
 *                    throughout the store.
 */
export function deriveHabitStats(
  habit: HabitShape,
  history: CompletionHistory,
  today?: string,
): HabitStats {
  // Mirror toDateKey(new Date()) from the store — local YYYY-MM-DD.
  const todayKey = today ?? new Date().toLocaleDateString('en-CA');

  const totalCompletions = Object.values(history).filter(
    (e) => (e?.count ?? 0) > 0,
  ).length;

  if (habit.frequencyType === 'weekly') {
    const target = resolveWeeklyTarget(habit);
    return {
      streak: computeWeeklyStreak(history, todayKey, target),
      longestStreak: computeLongestStreak(history, 'weekly', target),
      totalCompletions,
    };
  }

  // daily (default)
  return {
    streak: computeDailyStreak(history, todayKey),
    longestStreak: computeLongestStreak(history, 'daily', 1),
    totalCompletions,
  };
}
