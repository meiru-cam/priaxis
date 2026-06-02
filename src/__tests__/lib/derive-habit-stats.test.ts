/**
 * Tests for deriveHabitStats — parity-pinned against the existing
 * computeStreaksForHabit writer in src/stores/slices/habit-slice.ts.
 *
 * Key rules confirmed from the existing writer:
 *  - Daily streak walks backward from TODAY (no yesterday grace); streak=0 if today not hit.
 *  - Weekly streak walks backward week-by-week from the week of TODAY.
 *  - totalCompletions = count of history entries where count > 0.
 *  - longestStreak works per-frequencyType (daily: consecutive day run; weekly: consecutive week run).
 */

import { describe, it, expect } from 'vitest';
import { deriveHabitStats } from '../../lib/habits/derive-habit-stats';
import {
  computeStreaksForHabit,
  computeTotalCompletions,
} from '../../stores/slices/habit-slice';
import type { HabitCompletionEntry } from '../../types/task';

type CompletionHistory = Record<string, HabitCompletionEntry>;

function hitDays(dateKeys: string[]): CompletionHistory {
  const history: CompletionHistory = {};
  for (const d of dateKeys) {
    history[d] = { count: 1, timestamps: [`${d}T22:00:00.000Z`] };
  }
  return history;
}

// Reference dates: week of 2026-05-17 is Sun-2026-05-17 … Sat-2026-05-23
const TODAY_DAILY = '2026-05-23'; // Saturday
const TODAY_WEEKLY = '2026-05-23'; // Saturday

// ============================================================
// Empty history
// ============================================================
describe('deriveHabitStats — empty history', () => {
  it('returns all zeros for empty history (daily)', () => {
    const result = deriveHabitStats(
      { frequencyType: 'daily' },
      {},
      '2026-05-23',
    );
    expect(result).toEqual({ streak: 0, longestStreak: 0, totalCompletions: 0 });
  });

  it('returns all zeros for empty history (weekly)', () => {
    const result = deriveHabitStats(
      { frequencyType: 'weekly', daysOfWeek: [6] },
      {},
      '2026-05-23',
    );
    expect(result).toEqual({ streak: 0, longestStreak: 0, totalCompletions: 0 });
  });
});

// ============================================================
// Daily habit — streak rules
// ============================================================
describe('deriveHabitStats — daily streak', () => {
  it('consecutive history ending today → streak active', () => {
    const history = hitDays(['2026-05-20', '2026-05-21', '2026-05-22', TODAY_DAILY]);
    const result = deriveHabitStats({ frequencyType: 'daily' }, history, TODAY_DAILY);
    expect(result.streak).toBe(4);
    expect(result.longestStreak).toBe(4);
    expect(result.totalCompletions).toBe(4);
  });

  it('streak = 0 when today is NOT in history (stale/broken streak)', () => {
    // Last entry is yesterday — no yesterday grace; streak must be 0.
    const history = hitDays(['2026-05-20', '2026-05-21', '2026-05-22']);
    const result = deriveHabitStats({ frequencyType: 'daily' }, history, TODAY_DAILY);
    expect(result.streak).toBe(0);
    // longestStreak preserved from historical run
    expect(result.longestStreak).toBe(3);
    expect(result.totalCompletions).toBe(3);
  });

  it('gap in history — current streak shorter than longestStreak', () => {
    // Old run of 5, then gap, then 2 ending today
    const history = hitDays([
      '2026-05-10', '2026-05-11', '2026-05-12', '2026-05-13', '2026-05-14',
      // gap at 15
      '2026-05-22', TODAY_DAILY,
    ]);
    const result = deriveHabitStats({ frequencyType: 'daily' }, history, TODAY_DAILY);
    expect(result.streak).toBe(2);
    expect(result.longestStreak).toBe(5);
    expect(result.totalCompletions).toBe(7);
  });

  // ----- PARITY PIN: matches computeStreaksForHabit from habit-slice.ts -----
  it('PARITY PIN: matches existing writer output for 4-day run ending today', () => {
    // This fixture is taken from habit-weekly-streak.test.ts daily section.
    // computeStreaksForHabit({ frequencyType:'daily' }, history, '2026-05-23') => { streak:4, longestStreak:4 }
    const history = hitDays(['2026-05-20', '2026-05-21', '2026-05-22', '2026-05-23']);
    const result = deriveHabitStats({ frequencyType: 'daily' }, history, '2026-05-23');
    // Parity: writer returns streak=4, longestStreak=4
    expect(result.streak).toBe(4);
    expect(result.longestStreak).toBe(4);
    expect(result.totalCompletions).toBe(4);
  });

  it('PARITY PIN: streak=0 when today not hit (matches existing writer)', () => {
    // computeStreaksForHabit({ frequencyType:'daily' }, history, '2026-05-23') => streak=0
    const history = hitDays(['2026-05-20', '2026-05-21', '2026-05-22']);
    const result = deriveHabitStats({ frequencyType: 'daily' }, history, '2026-05-23');
    expect(result.streak).toBe(0);
  });
});

// ============================================================
// Weekly habit — streak rules
// ============================================================
describe('deriveHabitStats — weekly streak', () => {
  // Weeks (Sun-Sat): Week1=05-03..09, Week2=05-10..16, Week3=05-17..23
  const WEEK1 = ['2026-05-04', '2026-05-06', '2026-05-08']; // Mon, Wed, Fri
  const WEEK2 = ['2026-05-11', '2026-05-13', '2026-05-15']; // Mon, Wed, Fri
  const WEEK3 = ['2026-05-18', '2026-05-20', '2026-05-22']; // Mon, Wed, Fri

  it('3 consecutive weeks meeting target → streak 3', () => {
    const habit = { frequencyType: 'weekly' as const, daysOfWeek: [1, 3, 5] };
    const history = hitDays([...WEEK1, ...WEEK2, ...WEEK3]);
    const result = deriveHabitStats(habit, history, TODAY_WEEKLY);
    expect(result.streak).toBe(3);
    expect(result.longestStreak).toBe(3);
    expect(result.totalCompletions).toBe(9);
  });

  it('current week misses target → streak 0, longestStreak preserved', () => {
    const habit = { frequencyType: 'weekly' as const, daysOfWeek: [1, 3, 5] };
    // Week3 only has 1 day hit — below target of 3
    const history = hitDays([...WEEK1, ...WEEK2, '2026-05-18']);
    const result = deriveHabitStats(habit, history, TODAY_WEEKLY);
    expect(result.streak).toBe(0);
    expect(result.longestStreak).toBe(2);
    expect(result.totalCompletions).toBe(7);
  });

  // ----- PARITY PIN: matches computeStreaksForHabit from habit-slice.ts -----
  it('PARITY PIN: 3 consecutive weeks (matches existing writer)', () => {
    // Exact fixture from habit-weekly-streak.test.ts first test
    const habit = { frequencyType: 'weekly' as const, daysOfWeek: [1, 3, 5] };
    const history = hitDays([
      '2026-05-04', '2026-05-06', '2026-05-08',
      '2026-05-11', '2026-05-13', '2026-05-15',
      '2026-05-18', '2026-05-20', '2026-05-22',
    ]);
    const result = deriveHabitStats(habit, history, '2026-05-23');
    // Writer returns streak=3, longestStreak=3
    expect(result.streak).toBe(3);
    expect(result.longestStreak).toBe(3);
  });

  it('PARITY PIN: stale streak (week misses target) → streak=0', () => {
    const habit = { frequencyType: 'weekly' as const, daysOfWeek: [1, 3, 5] };
    const history = hitDays([
      '2026-05-04', '2026-05-06', '2026-05-08',
      '2026-05-11', '2026-05-13', '2026-05-15',
      '2026-05-18',
    ]);
    const result = deriveHabitStats(habit, history, '2026-05-23');
    // Writer returns streak=0, longestStreak=2
    expect(result.streak).toBe(0);
    expect(result.longestStreak).toBe(2);
  });
});

// ============================================================
// DUAL-CALL PARITY: deriveHabitStats == slice normalizer functions
//
// These tests import computeStreaksForHabit + computeTotalCompletions directly
// from habit-slice.ts (the canonical normalizer path, used by backfillHabit)
// and assert that deriveHabitStats produces identical output for the same
// input — proving functional parity between the read-time deriver and the
// write-time normalizer.
// ============================================================

describe('deriveHabitStats — dual-call parity with slice normalizer', () => {
  const TODAY = '2026-05-23';

  it('DAILY FIXTURE: parity with computeStreaksForHabit + computeTotalCompletions', () => {
    // A daily habit with a 4-day run and a prior gap.
    const habit = { frequencyType: 'daily' as const, daysOfWeek: undefined, targetDaysPerWeek: undefined };
    const history = hitDays([
      '2026-05-10', '2026-05-11', '2026-05-12',
      // gap at 13-19
      '2026-05-20', '2026-05-21', '2026-05-22', TODAY,
    ]);

    const derived = deriveHabitStats(habit, history, TODAY);

    // Call the slice normalizer functions directly — this is the canonical source.
    const sliceStreaks = computeStreaksForHabit(habit, history, TODAY);
    const sliceTotalCompletions = computeTotalCompletions(history);

    expect(derived.streak).toBe(sliceStreaks.streak);
    expect(derived.longestStreak).toBe(sliceStreaks.longestStreak);
    expect(derived.totalCompletions).toBe(sliceTotalCompletions);
  });

  it('WEEKLY FIXTURE: parity with computeStreaksForHabit + computeTotalCompletions', () => {
    // A weekly habit requiring Mon+Wed+Fri (3/week), covering 3 consecutive weeks.
    const habit = {
      frequencyType: 'weekly' as const,
      daysOfWeek: [1, 3, 5],
      targetDaysPerWeek: undefined,
    };
    const history = hitDays([
      '2026-05-04', '2026-05-06', '2026-05-08', // week 1
      '2026-05-11', '2026-05-13', '2026-05-15', // week 2
      '2026-05-18', '2026-05-20', '2026-05-22', // week 3 (partial — not meeting target on Sat)
    ]);

    const derived = deriveHabitStats(habit, history, TODAY);

    const sliceStreaks = computeStreaksForHabit(habit, history, TODAY);
    const sliceTotalCompletions = computeTotalCompletions(history);

    expect(derived.streak).toBe(sliceStreaks.streak);
    expect(derived.longestStreak).toBe(sliceStreaks.longestStreak);
    expect(derived.totalCompletions).toBe(sliceTotalCompletions);
  });
});

// ============================================================
// INTENTIONAL DIVERGENCE: targetPerDay > 1
//
// deriveHabitStats uses the canonical distinct-day semantics (matching
// backfillHabit's normalizer): a day with two check-ins counts as 1.
// The legacy checkInHabit cache writer instead increments totalCompletions
// by 1 per check-in (so the same day would count as 2).
// This test documents that the divergence is deliberate — canonical wins.
// ============================================================

describe('deriveHabitStats — intentional divergence from per-checkin cache', () => {
  it('targetPerDay:2, two check-ins on one day → totalCompletions === 1 (distinct days)', () => {
    // Simulate a targetPerDay:2 habit where the user checked in twice on 2026-05-23.
    // The legacy checkInHabit cache would have set totalCompletions=2 (one increment per call).
    // The canonical distinct-day count is 1 — that's what deriveHabitStats must return.
    const habit = { frequencyType: 'daily' as const, daysOfWeek: undefined, targetDaysPerWeek: undefined };
    const history: Record<string, HabitCompletionEntry> = {
      '2026-05-23': { count: 2, timestamps: ['2026-05-23T08:00:00.000Z', '2026-05-23T20:00:00.000Z'] },
    };

    const derived = deriveHabitStats(habit, history, '2026-05-23');

    // Canonical semantics: one distinct day with count > 0 = totalCompletions of 1.
    // (The stale cache would say 2 — that's the intentional divergence by design.)
    expect(derived.totalCompletions).toBe(1);

    // Also confirm this matches computeTotalCompletions (the normalizer formula).
    expect(derived.totalCompletions).toBe(computeTotalCompletions(history));
  });
});
