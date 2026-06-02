import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createTestGameStore } from './helpers/create-test-store';
import { deriveHabitStats } from '../lib/habits/derive-habit-stats';
import type { Habit, HabitCompletionEntry } from '../types/task';

type CompletionHistory = Record<string, HabitCompletionEntry>;

function hits(dateKeys: string[]): CompletionHistory {
  const history: CompletionHistory = {};
  for (const d of dateKeys) {
    history[d] = { count: 1, timestamps: [`${d}T22:00:00.000Z`] };
  }
  return history;
}

function makeHabit(overrides: Partial<Habit>): Habit {
  return {
    id: overrides.id || 'h_test',
    name: overrides.name || 'Test',
    frequencyType: overrides.frequencyType || 'daily',
    // streak / longestStreak / totalCompletions removed in v23b — derived on read.
    completionHistory: {},
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

// v23b: streaks are no longer persisted on the Habit — they are derived from
// completionHistory on read (deriveHabitStats). checkDailyReset no longer rewrites
// any streak cache. These tests now assert the derived values after a reset.
describe('habit streak derivation across a daily reset', () => {
  beforeEach(() => {
    // Fix "today" to a known Sunday (2026-05-24) so streak math is predictable.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-24T08:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('derives a daily habit streak of 0 when a day was missed', () => {
    // Habit was hit through 2026-05-22 (Fri). Today is Sun 2026-05-24 — Sat was
    // missed and today has no hit yet, so the derived streak is 0.
    const habit = makeHabit({
      id: 'h_daily_stale',
      frequencyType: 'daily',
      completionHistory: hits(['2026-05-18', '2026-05-19', '2026-05-20', '2026-05-21', '2026-05-22']),
    });
    const { store } = createTestGameStore({
      persist: false,
      overrides: { recurring: { habits: [habit] }, system: { lastReset: 'Sat May 23 2026', version: 24 } },
    });

    store.getState().checkDailyReset();

    const refreshed = store.getState().recurring.habits.find((h) => h.id === 'h_daily_stale')!;
    const stats = deriveHabitStats(refreshed, refreshed.completionHistory);
    expect(stats.streak).toBe(0);
    expect(stats.longestStreak).toBe(5);
  });

  it('derives a daily habit streak of 0 on a day with no hit yet', () => {
    const habit = makeHabit({
      id: 'h_daily_alive',
      frequencyType: 'daily',
      completionHistory: hits([
        '2026-05-19', '2026-05-20', '2026-05-21', '2026-05-22', '2026-05-23',
      ]),
    });
    const { store } = createTestGameStore({
      persist: false,
      overrides: { recurring: { habits: [habit] }, system: { lastReset: 'Sat May 23 2026', version: 24 } },
    });

    store.getState().checkDailyReset();

    const refreshed = store.getState().recurring.habits.find((h) => h.id === 'h_daily_alive')!;
    const stats = deriveHabitStats(refreshed, refreshed.completionHistory);
    // Today (Sun) has no hit yet, so streak walks from today and breaks immediately.
    expect(stats.streak).toBe(0);
    expect(stats.longestStreak).toBe(5);
  });

  it('derives a weekly habit streak of 0 when last week missed target', () => {
    // Saturday-only habit; hit Sat 2026-05-09 and 2026-05-16, so longest=2.
    // Last Sat (2026-05-23) missed → this week's target not met → streak is 0.
    const habit = makeHabit({
      id: 'h_weekly',
      frequencyType: 'weekly',
      daysOfWeek: [6], // Saturday
      completionHistory: hits(['2026-05-09', '2026-05-16']),
    });
    const { store } = createTestGameStore({
      persist: false,
      overrides: { recurring: { habits: [habit] }, system: { lastReset: 'Sat May 23 2026', version: 24 } },
    });

    store.getState().checkDailyReset();

    const refreshed = store.getState().recurring.habits.find((h) => h.id === 'h_weekly')!;
    const stats = deriveHabitStats(refreshed, refreshed.completionHistory);
    expect(stats.streak).toBe(0);
    expect(stats.longestStreak).toBe(2);
  });

  it('derives longestStreak even when current streak is 0', () => {
    const habit = makeHabit({
      id: 'h_keeps_longest',
      frequencyType: 'daily',
      completionHistory: hits(['2026-04-01', '2026-04-02', '2026-04-03']),
    });
    const { store } = createTestGameStore({
      persist: false,
      overrides: { recurring: { habits: [habit] }, system: { lastReset: 'Sat May 23 2026', version: 24 } },
    });

    store.getState().checkDailyReset();

    const refreshed = store.getState().recurring.habits.find((h) => h.id === 'h_keeps_longest')!;
    const stats = deriveHabitStats(refreshed, refreshed.completionHistory);
    expect(stats.longestStreak).toBe(3);
  });

  it('leaves completionHistory untouched when lastReset === today', () => {
    const habit = makeHabit({
      id: 'h_idempotent',
      frequencyType: 'daily',
      completionHistory: hits(['2026-05-24']),
    });
    const { store } = createTestGameStore({
      persist: false,
      overrides: { recurring: { habits: [habit] }, system: { lastReset: 'Sun May 24 2026', version: 24 } },
    });

    store.getState().checkDailyReset();

    const refreshed = store.getState().recurring.habits.find((h) => h.id === 'h_idempotent')!;
    expect(refreshed.completionHistory).toEqual(hits(['2026-05-24']));
  });
});
