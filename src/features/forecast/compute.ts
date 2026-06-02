/**
 * Forecast compute layer — pure functions, zero I/O, zero AI.
 *
 * Takes Habit data, returns observable stats and binomial-CI projections.
 * Tested in src/__tests__/forecast/compute.test.ts.
 */

import type { Habit } from '../../types/task';

export interface HabitStats {
  windowDays: number;             // requested window
  effectiveWindowDays: number;    // min(daysSinceCreation, windowDays)
  completedDays: number;          // days in effective window with ≥1 completion
  rate: number;                   // completedDays / effectiveWindowDays, 0-1
  streak: number;                 // current consecutive days through `today`
  longestStreak: number;
  firstCompletion: string | null; // YYYY-MM-DD
  lastCompletion: string | null;  // YYYY-MM-DD
  trend: 'up' | 'flat' | 'down' | 'insufficient';
}

export interface Projection {
  horizonDays: number;
  rateAssumption: number;          // 0-1
  expectedCompletions: number;     // round(rate * horizonDays)
  marginLow: number;               // 95% CI lower (binomial)
  marginHigh: number;
}

export interface CompoundMetric {
  key: string;
  label: string;
  value: number;
  unit: string;
  assumption: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function daysBetween(later: Date, earlier: Date): number {
  return Math.floor((later.getTime() - earlier.getTime()) / MS_PER_DAY);
}

function listWindowDates(today: Date, windowDays: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < windowDays; i++) {
    const d = new Date(today);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - i);
    out.push(toISODate(d));
  }
  return out; // newest-first
}

function isDayCompleted(habit: Habit, isoDate: string): boolean {
  const entry = habit.completionHistory?.[isoDate];
  return !!entry && (entry.count ?? 0) > 0;
}

function computeStreak(habit: Habit, today: Date): number {
  let streak = 0;
  const cursor = new Date(today);
  cursor.setUTCHours(0, 0, 0, 0);
  while (true) {
    const iso = toISODate(cursor);
    if (isDayCompleted(habit, iso)) {
      streak++;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function computeLongestStreak(habit: Habit): number {
  const days = Object.keys(habit.completionHistory ?? {})
    .filter((iso) => isDayCompleted(habit, iso))
    .sort();
  if (days.length === 0) return 0;
  let longest = 1;
  let current = 1;
  for (let i = 1; i < days.length; i++) {
    const prev = new Date(days[i - 1] + 'T00:00:00Z');
    const next = new Date(days[i] + 'T00:00:00Z');
    if (daysBetween(next, prev) === 1) {
      current++;
      longest = Math.max(longest, current);
    } else {
      current = 1;
    }
  }
  return longest;
}

function computeTrend(habit: Habit, today: Date): HabitStats['trend'] {
  const last7 = listWindowDates(today, 7);
  const yesterday = new Date(today);
  yesterday.setUTCDate(yesterday.getUTCDate() - 7);
  const prev7 = listWindowDates(yesterday, 7);

  const daysSinceCreation = habit.createdAt
    ? daysBetween(today, new Date(habit.createdAt))
    : 0;
  if (daysSinceCreation < 14) return 'insufficient';

  const last7Done = last7.filter((d) => isDayCompleted(habit, d)).length;
  const prev7Done = prev7.filter((d) => isDayCompleted(habit, d)).length;
  const delta = last7Done - prev7Done;
  if (delta >= 2) return 'up';
  if (delta <= -2) return 'down';
  return 'flat';
}

export function computeHabitStats(habit: Habit, today: Date, windowDays = 30): HabitStats {
  const todayUTC = new Date(today);
  todayUTC.setUTCHours(0, 0, 0, 0);

  const created = habit.createdAt ? new Date(habit.createdAt) : todayUTC;
  const daysSinceCreation = Math.max(0, daysBetween(todayUTC, created) + 1);
  const effectiveWindowDays = Math.min(daysSinceCreation, windowDays);

  const windowDates = listWindowDates(todayUTC, effectiveWindowDays);
  const completedDays = windowDates.filter((d) => isDayCompleted(habit, d)).length;

  const rate = effectiveWindowDays === 0 ? 0 : completedDays / effectiveWindowDays;

  const allCompletionDays = Object.keys(habit.completionHistory ?? {})
    .filter((iso) => isDayCompleted(habit, iso))
    .sort();

  return {
    windowDays,
    effectiveWindowDays,
    completedDays,
    rate,
    streak: computeStreak(habit, todayUTC),
    longestStreak: computeLongestStreak(habit),
    firstCompletion: allCompletionDays[0] ?? null,
    lastCompletion: allCompletionDays[allCompletionDays.length - 1] ?? null,
    trend: computeTrend(habit, todayUTC),
  };
}

/**
 * 95% binomial confidence interval (normal approximation).
 * Conservative for small n; we display the bounds with sample-size caveat.
 */
function binomialMargins(rate: number, horizonDays: number): { low: number; high: number } {
  const expected = rate * horizonDays;
  const std = Math.sqrt(horizonDays * rate * (1 - rate));
  const margin = 1.96 * std;
  return {
    low: Math.max(0, Math.round(expected - margin)),
    high: Math.min(horizonDays, Math.round(expected + margin)),
  };
}

export function projectHabit(stats: HabitStats, horizonDays: number): Projection {
  const { low, high } = binomialMargins(stats.rate, horizonDays);
  return {
    horizonDays,
    rateAssumption: stats.rate,
    expectedCompletions: Math.round(stats.rate * horizonDays),
    marginLow: low,
    marginHigh: high,
  };
}

export function counterfactual(
  _stats: HabitStats,
  rateOverride: number,
  horizonDays: number,
): Projection {
  const rate = Math.max(0, Math.min(1, rateOverride));
  const { low, high } = binomialMargins(rate, horizonDays);
  return {
    horizonDays,
    rateAssumption: rate,
    expectedCompletions: Math.round(rate * horizonDays),
    marginLow: low,
    marginHigh: high,
  };
}

/**
 * Compound metrics that translate raw completion counts into vivid units.
 * Habit-family-specific, hard-coded for MVP. Expanded by Phase 3.
 *
 * Sleep / wake habits → "morning hours": each early night yields ~1.5 hrs of
 * pre-work morning window vs sleeping in. Assumption documented inline.
 */
export function compoundMetrics(habit: Habit, projection: Projection): CompoundMetric[] {
  const name = habit.name.toLowerCase();
  const isSleep = name.includes('sleep') || name.includes('bed');
  const isWake = name.includes('wake') || name.includes('rise') || name.includes('morning');

  const out: CompoundMetric[] = [];

  if (isSleep || isWake) {
    out.push({
      key: 'morning_hours',
      label: 'Extra morning hours',
      value: Math.round(projection.expectedCompletions * 1.5),
      unit: 'hours',
      assumption: 'each early night ≈ 1.5 hrs of pre-work morning window',
    });
  }

  return out;
}
