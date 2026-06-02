import { describe, it, expect } from 'vitest';
import { computeStreaksForHabit } from '../stores/slices/habit-slice';
import type { Habit, HabitCompletionEntry } from '../types/task';

type CompletionHistory = Record<string, HabitCompletionEntry>;

function hitDays(dateKeys: string[]): CompletionHistory {
  const history: CompletionHistory = {};
  for (const d of dateKeys) {
    history[d] = { count: 1, timestamps: [`${d}T22:00:00.000Z`] };
  }
  return history;
}

// Helpers — week of 2026-05-17 is Sun-Sat (Sunday=05-17, Saturday=05-23). All
// dates below use that reference week and the two preceding ones.
const WEEK1_SUN = '2026-05-03';
const WEEK1_MON = '2026-05-04';
const WEEK1_WED = '2026-05-06';
const WEEK1_FRI = '2026-05-08';
const WEEK1_SAT = '2026-05-09';

const WEEK2_MON = '2026-05-11';
const WEEK2_WED = '2026-05-13';
const WEEK2_FRI = '2026-05-15';

const WEEK3_MON = '2026-05-18';
const WEEK3_WED = '2026-05-20';
const WEEK3_FRI = '2026-05-22';
const WEEK3_SAT = '2026-05-23';

const TODAY = WEEK3_SAT;

describe('computeStreaksForHabit — weekly', () => {
  it('counts 3 consecutive weeks meeting daysOfWeek target', () => {
    const habit = { frequencyType: 'weekly' as const, daysOfWeek: [1, 3, 5] };
    const history = hitDays([
      WEEK1_MON, WEEK1_WED, WEEK1_FRI,
      WEEK2_MON, WEEK2_WED, WEEK2_FRI,
      WEEK3_MON, WEEK3_WED, WEEK3_FRI,
    ]);
    const { streak, longestStreak } = computeStreaksForHabit(habit, history, TODAY);
    expect(streak).toBe(3);
    expect(longestStreak).toBe(3);
  });

  it('resets streak when the current week misses target', () => {
    const habit = { frequencyType: 'weekly' as const, daysOfWeek: [1, 3, 5] };
    // Week 3 only has Mon hit → 1 < 3 target → current streak collapses to 0.
    const history = hitDays([
      WEEK1_MON, WEEK1_WED, WEEK1_FRI,
      WEEK2_MON, WEEK2_WED, WEEK2_FRI,
      WEEK3_MON,
    ]);
    const { streak, longestStreak } = computeStreaksForHabit(habit, history, TODAY);
    expect(streak).toBe(0);
    expect(longestStreak).toBe(2); // weeks 1 + 2 still count toward longest
  });

  it('resets a multi-week streak after a gap week, even if later weeks meet target', () => {
    const habit = { frequencyType: 'weekly' as const, daysOfWeek: [1, 3, 5] };
    // Week 2 misses target (only Mon); week 3 hits → current streak = 1.
    const history = hitDays([
      WEEK1_MON, WEEK1_WED, WEEK1_FRI,
      WEEK2_MON,
      WEEK3_MON, WEEK3_WED, WEEK3_FRI,
    ]);
    const { streak, longestStreak } = computeStreaksForHabit(habit, history, TODAY);
    expect(streak).toBe(1);
    expect(longestStreak).toBe(1);
  });

  it('falls back to targetDaysPerWeek when daysOfWeek is unset (any-N-days mode)', () => {
    const habit = { frequencyType: 'weekly' as const, targetDaysPerWeek: 3 };
    // Week 1: 3 days, week 2: 3 days, week 3: 2 days → streak collapses now.
    const history = hitDays([
      WEEK1_SUN, WEEK1_MON, WEEK1_WED,
      WEEK2_MON, WEEK2_WED, WEEK2_FRI,
      WEEK3_MON, WEEK3_WED,
    ]);
    const { streak, longestStreak } = computeStreaksForHabit(habit, history, TODAY);
    expect(streak).toBe(0);
    expect(longestStreak).toBe(2);
  });

  it('returns zero when no history', () => {
    const habit = { frequencyType: 'weekly' as const, daysOfWeek: [6] };
    const { streak, longestStreak } = computeStreaksForHabit(habit, {}, TODAY);
    expect(streak).toBe(0);
    expect(longestStreak).toBe(0);
  });

  it('with a single-day weekly schedule (Saturday only), 3 consecutive Saturdays → streak 3', () => {
    const habit = { frequencyType: 'weekly' as const, daysOfWeek: [6] };
    const history = hitDays([WEEK1_SAT, '2026-05-16', WEEK3_SAT]);
    const { streak, longestStreak } = computeStreaksForHabit(habit, history, TODAY);
    expect(streak).toBe(3);
    expect(longestStreak).toBe(3);
  });
});

describe('computeStreaksForHabit — daily', () => {
  it('counts consecutive days ending today', () => {
    const habit: Pick<Habit, 'frequencyType'> = { frequencyType: 'daily' };
    const history = hitDays([
      '2026-05-20', '2026-05-21', '2026-05-22', '2026-05-23',
    ]);
    const { streak, longestStreak } = computeStreaksForHabit(habit, history, '2026-05-23');
    expect(streak).toBe(4);
    expect(longestStreak).toBe(4);
  });

  it('resets to zero when today is not hit', () => {
    const habit: Pick<Habit, 'frequencyType'> = { frequencyType: 'daily' };
    const history = hitDays(['2026-05-20', '2026-05-21', '2026-05-22']);
    const { streak } = computeStreaksForHabit(habit, history, '2026-05-23');
    expect(streak).toBe(0);
  });
});
