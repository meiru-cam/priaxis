// src/__tests__/analytics.test.ts

import { describe, it, expect } from 'vitest';
import { computeDailySummary } from '../../scripts/analytics/daily-summary.ts';
import { computeWeeklyRollup } from '../../scripts/analytics/weekly-rollup.ts';
import type { DailySummary } from '../../scripts/analytics/types.ts';

function makeEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'task.completed',
    timestamp: '2026-04-04T10:00:00.000Z',
    entity: { type: 'task', id: 'task-1', name: 'Test Task' },
    details: {},
    relations: { causes: [], causedBy: [], subevents: [], parentEvent: null, before: [], after: [], concurrent: [] },
    analysis: null,
    ...overrides,
  };
}

describe('computeDailySummary', () => {
  it('returns zero counts for empty events', () => {
    const result = computeDailySummary([], '2026-04-04');
    expect(result.date).toBe('2026-04-04');
    expect(result.tasksCompleted).toBe(0);
    expect(result.tasksCreated).toBe(0);
    expect(result.pomodoroMinutes).toBe(0);
    expect(result.questProgress).toEqual([]);
    expect(result.categoryCounts).toEqual({});
  });

  it('counts task completions and creations', () => {
    const events = [
      makeEvent({ type: 'task.completed' }),
      makeEvent({ type: 'task.completed' }),
      makeEvent({ type: 'task.created' }),
    ];
    const result = computeDailySummary(events, '2026-04-04');
    expect(result.tasksCompleted).toBe(2);
    expect(result.tasksCreated).toBe(1);
  });

  it('groups completions by category', () => {
    const events = [
      makeEvent({ type: 'task.completed', details: { category: 'Work' } }),
      makeEvent({ type: 'task.completed', details: { category: 'Work' } }),
      makeEvent({ type: 'task.completed', details: { category: 'Health' } }),
    ];
    const result = computeDailySummary(events, '2026-04-04');
    expect(result.categoryCounts).toEqual({ Work: 2, Health: 1 });
  });

  it('accumulates pomodoro minutes', () => {
    const events = [
      makeEvent({ type: 'pomodoro.completed', details: { durationMinutes: 25 } }),
      makeEvent({ type: 'pomodoro.completed', details: { durationMinutes: 25 } }),
    ];
    const result = computeDailySummary(events, '2026-04-04');
    expect(result.pomodoroMinutes).toBe(50);
  });

  it('tracks quest progress deltas', () => {
    const events = [
      makeEvent({ type: 'quest.updated', entity: { type: 'quest', id: 'q1', name: 'Quest 1' }, details: { progressDelta: 20 } }),
      makeEvent({ type: 'quest.updated', entity: { type: 'quest', id: 'q1', name: 'Quest 1' }, details: { progressDelta: 10 } }),
    ];
    const result = computeDailySummary(events, '2026-04-04');
    expect(result.questProgress).toEqual([{ questId: 'q1', delta: 30 }]);
  });

  it('handles unknown event types gracefully', () => {
    const events = [
      makeEvent({ type: 'unknown.type' }),
    ];
    const result = computeDailySummary(events, '2026-04-04');
    expect(result.tasksCompleted).toBe(0);
  });
});

function makeDailySummary(overrides: Partial<DailySummary> = {}): DailySummary {
  return {
    date: '2026-04-04',
    tasksCompleted: 3,
    tasksCreated: 1,
    questProgress: [],
    categoryCounts: { Work: 2, Health: 1 },
    streaks: { current: 0, longest: 0 },
    pomodoroMinutes: 50,
    ...overrides,
  };
}

describe('computeWeeklyRollup', () => {
  it('computes completion velocity as avg tasks/day', () => {
    const summaries = [
      makeDailySummary({ date: '2026-03-30', tasksCompleted: 4 }),
      makeDailySummary({ date: '2026-03-31', tasksCompleted: 6 }),
    ];
    const rollup = computeWeeklyRollup(summaries, '2026-03-30', '2026-04-05');
    expect(rollup.trends.completionVelocity).toBe(5);
  });

  it('computes category balance as percentages', () => {
    const summaries = [
      makeDailySummary({ categoryCounts: { Work: 3, Health: 1 } }),
      makeDailySummary({ categoryCounts: { Work: 1, Health: 3 } }),
    ];
    const rollup = computeWeeklyRollup(summaries, '2026-03-30', '2026-04-05');
    expect(rollup.trends.categoryBalance['Work']).toBe(0.5);
    expect(rollup.trends.categoryBalance['Health']).toBe(0.5);
  });

  it('computes streak health from daily summaries', () => {
    const summaries = [
      makeDailySummary({ tasksCompleted: 3 }),
      makeDailySummary({ tasksCompleted: 0 }),
      makeDailySummary({ tasksCompleted: 5 }),
    ];
    const rollup = computeWeeklyRollup(summaries, '2026-03-30', '2026-04-05');
    expect(rollup.trends.streakHealth).toBeCloseTo(2 / 3, 2);
  });

  it('returns empty trends for no summaries', () => {
    const rollup = computeWeeklyRollup([], '2026-03-30', '2026-04-05');
    expect(rollup.trends.completionVelocity).toBe(0);
    expect(rollup.trends.categoryBalance).toEqual({});
    expect(rollup.trends.streakHealth).toBe(0);
    expect(rollup.trends.estimationAccuracy).toBeNull();
  });

  it('includes focus distribution from quest progress', () => {
    const summaries = [
      makeDailySummary({ questProgress: [{ questId: 'q1', delta: 20 }, { questId: 'q2', delta: 10 }] }),
      makeDailySummary({ questProgress: [{ questId: 'q1', delta: 10 }] }),
    ];
    const rollup = computeWeeklyRollup(summaries, '2026-03-30', '2026-04-05');
    expect(rollup.trends.focusDistribution['q1']).toBe(0.75);
    expect(rollup.trends.focusDistribution['q2']).toBe(0.25);
  });
});
