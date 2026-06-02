import { describe, it, expect } from 'vitest';
import {
  computeHabitStats,
  projectHabit,
  counterfactual,
  compoundMetrics,
} from '../../features/forecast/compute';
import type { Habit } from '../../types/task';

const TODAY = new Date('2026-04-25T00:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function makeHabit(overrides: Partial<Habit>): Habit {
  return {
    id: 'h1',
    name: 'Sleep before 23:00',
    frequencyType: 'daily',
    targetPerDay: 1,
    completionHistory: {},
    active: true,
    createdAt: new Date(TODAY.getTime() - 30 * DAY).toISOString(),
    seasonId: 's1',
    ...overrides,
  };
}

function isoDaysAgo(n: number): string {
  return new Date(TODAY.getTime() - n * DAY).toISOString().slice(0, 10);
}

function buildHistory(daysAgo: number[]): Habit['completionHistory'] {
  const h: Habit['completionHistory'] = {};
  for (const d of daysAgo) {
    h[isoDaysAgo(d)] = { count: 1, timestamps: [`${isoDaysAgo(d)}T22:00:00Z`] };
  }
  return h;
}

describe('computeHabitStats', () => {
  it('zero-data habit reports 0% rate and insufficient trend', () => {
    const habit = makeHabit({});
    const stats = computeHabitStats(habit, TODAY, 30);
    expect(stats.completedDays).toBe(0);
    expect(stats.rate).toBe(0);
    expect(stats.streak).toBe(0);
    expect(stats.longestStreak).toBe(0);
    expect(stats.firstCompletion).toBeNull();
    expect(stats.lastCompletion).toBeNull();
  });

  it('counts completions in the rolling window correctly', () => {
    const habit = makeHabit({
      completionHistory: buildHistory([0, 1, 2, 5, 8, 14, 20, 35]), // 35 outside 30-day window
    });
    const stats = computeHabitStats(habit, TODAY, 30);
    expect(stats.completedDays).toBe(7); // 0,1,2,5,8,14,20
    expect(stats.rate).toBeCloseTo(7 / 30, 3);
  });

  it('caps effective window at days-since-creation', () => {
    const habit = makeHabit({
      createdAt: new Date(TODAY.getTime() - 9 * DAY).toISOString(),
      completionHistory: buildHistory([0, 1, 2]),
    });
    const stats = computeHabitStats(habit, TODAY, 30);
    expect(stats.effectiveWindowDays).toBe(10); // 9 days ago + today = 10 day window
    expect(stats.completedDays).toBe(3);
    expect(stats.rate).toBeCloseTo(3 / 10, 3);
  });

  it('computes current streak through today', () => {
    const habit = makeHabit({
      completionHistory: buildHistory([0, 1, 2, 3, 5]), // gap at day 4 breaks streak
    });
    const stats = computeHabitStats(habit, TODAY, 30);
    expect(stats.streak).toBe(4); // 0,1,2,3
  });

  it('current streak is 0 if today is not completed', () => {
    const habit = makeHabit({
      completionHistory: buildHistory([1, 2, 3]),
    });
    const stats = computeHabitStats(habit, TODAY, 30);
    expect(stats.streak).toBe(0);
  });

  it('longest streak considers entire history, not just window', () => {
    const habit = makeHabit({
      createdAt: new Date(TODAY.getTime() - 100 * DAY).toISOString(),
      completionHistory: buildHistory([
        50, 51, 52, 53, 54, 55, // 6-day streak way back
        0, 1,                     // 2-day streak now
      ]),
    });
    const stats = computeHabitStats(habit, TODAY, 30);
    expect(stats.longestStreak).toBe(6);
  });

  it('reports trend up when last-7 beats prev-7 by ≥2', () => {
    const habit = makeHabit({
      completionHistory: buildHistory([0, 1, 2, 3, 4, /* prev-7 */ 10]),
    });
    const stats = computeHabitStats(habit, TODAY, 30);
    expect(stats.trend).toBe('up');
  });

  it('reports trend down when last-7 trails prev-7 by ≥2', () => {
    const habit = makeHabit({
      completionHistory: buildHistory([/* last-7 */ 1, /* prev-7 */ 7, 8, 9, 10]),
    });
    const stats = computeHabitStats(habit, TODAY, 30);
    expect(stats.trend).toBe('down');
  });

  it('reports insufficient trend if habit < 14 days old', () => {
    const habit = makeHabit({
      createdAt: new Date(TODAY.getTime() - 10 * DAY).toISOString(),
      completionHistory: buildHistory([0, 1, 2]),
    });
    const stats = computeHabitStats(habit, TODAY, 30);
    expect(stats.trend).toBe('insufficient');
  });
});

describe('projectHabit', () => {
  it('expected completions = round(rate × horizon)', () => {
    const stats = computeHabitStats(
      makeHabit({ completionHistory: buildHistory([0, 1, 2, 5, 8, 14, 20]) }),
      TODAY,
      30,
    );
    const projection = projectHabit(stats, 180);
    expect(projection.expectedCompletions).toBe(Math.round((7 / 30) * 180)); // 42
    expect(projection.rateAssumption).toBeCloseTo(7 / 30);
    expect(projection.marginLow).toBeLessThan(projection.expectedCompletions);
    expect(projection.marginHigh).toBeGreaterThan(projection.expectedCompletions);
  });

  it('zero rate produces zero expected and zero margin', () => {
    const stats = computeHabitStats(makeHabit({}), TODAY, 30);
    const projection = projectHabit(stats, 180);
    expect(projection.expectedCompletions).toBe(0);
    expect(projection.marginLow).toBe(0);
    expect(projection.marginHigh).toBe(0);
  });

  it('100% rate caps margins at horizonDays', () => {
    const habit = makeHabit({
      completionHistory: buildHistory(Array.from({ length: 30 }, (_, i) => i)),
    });
    const stats = computeHabitStats(habit, TODAY, 30);
    expect(stats.rate).toBe(1);
    const projection = projectHabit(stats, 180);
    expect(projection.expectedCompletions).toBe(180);
    expect(projection.marginHigh).toBeLessThanOrEqual(180);
  });
});

describe('counterfactual', () => {
  it('clamps rate override into [0, 1]', () => {
    const stats = computeHabitStats(makeHabit({}), TODAY, 30);
    const high = counterfactual(stats, 1.5, 180);
    const low = counterfactual(stats, -0.5, 180);
    expect(high.rateAssumption).toBe(1);
    expect(low.rateAssumption).toBe(0);
  });

  it('produces independent projection at the override rate', () => {
    const stats = computeHabitStats(
      makeHabit({ completionHistory: buildHistory([0, 1, 2]) }),
      TODAY,
      30,
    );
    const cf = counterfactual(stats, 0.6, 180);
    expect(cf.rateAssumption).toBe(0.6);
    expect(cf.expectedCompletions).toBe(108);
  });
});

describe('compoundMetrics', () => {
  it('sleep habit yields morning_hours metric', () => {
    const habit = makeHabit({ name: 'Sleep before 23:00' });
    const metrics = compoundMetrics(habit, {
      horizonDays: 180,
      rateAssumption: 0.5,
      expectedCompletions: 90,
      marginLow: 75,
      marginHigh: 105,
    });
    expect(metrics).toHaveLength(1);
    expect(metrics[0].key).toBe('morning_hours');
    expect(metrics[0].value).toBe(135); // 90 × 1.5
    expect(metrics[0].assumption).toContain('1.5');
  });

  it('wake habit also yields morning_hours metric', () => {
    const habit = makeHabit({ name: 'Wake before 7:00' });
    const metrics = compoundMetrics(habit, {
      horizonDays: 180,
      rateAssumption: 0.5,
      expectedCompletions: 90,
      marginLow: 75,
      marginHigh: 105,
    });
    expect(metrics).toHaveLength(1);
    expect(metrics[0].key).toBe('morning_hours');
  });

  it('non-sleep habit yields no metrics in MVP', () => {
    const habit = makeHabit({ name: 'Eat vegetables with at least 1 meal' });
    const metrics = compoundMetrics(habit, {
      horizonDays: 180,
      rateAssumption: 0.5,
      expectedCompletions: 90,
      marginLow: 75,
      marginHigh: 105,
    });
    expect(metrics).toHaveLength(0);
  });
});
