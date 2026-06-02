import { describe, it, expect } from 'vitest';

import { isMeaningfulDay, DEFAULT_DAILY_THRESHOLDS } from '../lib/daily-reward-threshold';
import type { CustomTask } from '../types/task';
import { toDateKey } from '../stores/helpers/date-utils';
import { createTestGameStore } from './helpers/create-test-store';

const today = toDateKey(new Date());
const task = (overrides: Partial<CustomTask>): CustomTask => ({
  id: 't', name: 'x', status: 'completed', important: false, effort: 'medium',
  taskType: 'tax', completedAt: `${today}T10:00:00Z`, createdAt: `${today}T00:00:00Z`,
  completed: true, ...overrides,
} as CustomTask);

describe('isMeaningfulDay', () => {
  it('returns false for an empty day', () => {
    expect(isMeaningfulDay({ date: today, completedTasks: [], habitCheckinsToday: 0 })).toBe(false);
  });

  it('returns true when all AND criteria are met (1 creative + 2 maintenance + 1 habit)', () => {
    const completed = [
      task({ id: '1', taskType: 'creative' }),
      task({ id: '2', taskType: 'maintenance' }),
      task({ id: '3', taskType: 'maintenance' }),
    ];
    expect(isMeaningfulDay({ date: today, completedTasks: completed, habitCheckinsToday: 1 })).toBe(true);
  });

  it('returns false when creative tasks are missing', () => {
    const completed = [
      task({ id: '1', taskType: 'maintenance' }),
      task({ id: '2', taskType: 'maintenance' }),
    ];
    expect(isMeaningfulDay({ date: today, completedTasks: completed, habitCheckinsToday: 1 })).toBe(false);
  });

  it('returns false when maintenance count is below threshold', () => {
    const completed = [
      task({ id: '1', taskType: 'creative' }),
      task({ id: '2', taskType: 'maintenance' }), // only 1, need 2
    ];
    expect(isMeaningfulDay({ date: today, completedTasks: completed, habitCheckinsToday: 1 })).toBe(false);
  });

  it('returns false when habit checkins are below threshold', () => {
    const completed = [
      task({ id: '1', taskType: 'creative' }),
      task({ id: '2', taskType: 'maintenance' }),
      task({ id: '3', taskType: 'maintenance' }),
    ];
    expect(isMeaningfulDay({ date: today, completedTasks: completed, habitCheckinsToday: 0 })).toBe(false);
  });

  it('respects custom thresholds — habits: 0 means habits not required', () => {
    const completed = [
      task({ id: '1', taskType: 'creative' }),
      task({ id: '2', taskType: 'maintenance' }),
      task({ id: '3', taskType: 'maintenance' }),
    ];
    expect(isMeaningfulDay(
      { date: today, completedTasks: completed, habitCheckinsToday: 0 },
      { ...DEFAULT_DAILY_THRESHOLDS, habits: 0 },
    )).toBe(true);
  });

  it('only counts tasks completed today (by completedAt YYYY-MM-DD)', () => {
    const yesterday = task({ id: '0', taskType: 'creative', completedAt: '2020-01-01T10:00:00Z' });
    const completed = [
      yesterday,
      task({ id: '1', taskType: 'creative' }),   // today → counted
      task({ id: '2', taskType: 'maintenance' }),  // today → counted
      task({ id: '3', taskType: 'maintenance' }),  // today → counted
    ];
    // creative=1 (yesterday ignored), maintenance=2, habits=1 → all met
    expect(isMeaningfulDay({ date: today, completedTasks: completed, habitCheckinsToday: 1 })).toBe(true);
    // creative=0 from today perspective (only yesterday's), so should still be 1 (id:1 is today)
  });

  it('matches tasks completed "now" regardless of UTC/local disagreement (regression)', () => {
    // Regression: at 02:00 GMT+8 = 18:00 UTC prev day, tasks were undercounted.
    // Fix: both sides normalize via toDateKey (local ymd).
    const now = new Date();
    const localYmd = toDateKey(now);
    const completed: CustomTask[] = [
      task({ id: '1', taskType: 'creative', completedAt: now.toISOString() }),
      task({ id: '2', taskType: 'maintenance', completedAt: now.toISOString() }),
      task({ id: '3', taskType: 'maintenance', completedAt: now.toISOString() }),
    ];
    expect(isMeaningfulDay({ date: localYmd, completedTasks: completed, habitCheckinsToday: 1 })).toBe(true);
  });
});

describe('daily reward trigger (integration)', () => {
  it('generates a daily sticker when task completions cross the threshold', () => {
    const { store } = createTestGameStore({ persist: false });
    // Set thresholds with habits: 0 so we can trigger via tasks alone in a unit test
    store.setState((st) => ({
      rewards: {
        ...st.rewards,
        dailyText: 'drink 1 milk tea',
        lastDailyDate: undefined,
        dailyThresholds: { creative: 1, maintenance: 1, habits: 0 },
      },
    }));
    store.getState().addTask({ name: 'creative-task', important: false, effort: 'medium', taskType: 'creative' } as any);
    store.getState().addTask({ name: 'maint-task', important: false, effort: 'medium', taskType: 'maintenance' } as any);
    for (const id of store.getState().entities.tasks.map((t) => t.id)) {
      store.getState().completeTask(id);
    }
    const dailyStickers = (store.getState().rewards.pool || []).filter((s) => s.sourceType === 'daily');
    expect(dailyStickers.length).toBeGreaterThanOrEqual(1);
    expect(dailyStickers[0].verb).toBe('drink');
    expect(dailyStickers[0].object).toContain('milk');
  });

  it('does not double-fire on the same day', () => {
    const { store } = createTestGameStore({ persist: false });
    store.setState((st) => ({
      rewards: {
        ...st.rewards,
        dailyText: 'drink 1 milk tea',
        dailyThresholds: { creative: 1, maintenance: 1, habits: 0 },
      },
    }));
    for (const [name, type] of [['a', 'creative'], ['b', 'maintenance'], ['c', 'creative'], ['d', 'maintenance']]) {
      store.getState().addTask({ name, important: false, effort: 'medium', taskType: type } as any);
    }
    for (const id of store.getState().entities.tasks.map((t) => t.id)) {
      store.getState().completeTask(id);
    }
    const dailyStickers = (store.getState().rewards.pool || []).filter((s) => s.sourceType === 'daily');
    expect(dailyStickers.length).toBe(1);
  });
});
