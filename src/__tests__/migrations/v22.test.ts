import { describe, it, expect } from 'vitest';
import { migrateV21ToV22 } from '../../stores/migrations/v22-merge-recurring-into-habits';

const baseHabit = {
  id: 'habit_existing',
  name: 'Sleep early',
  frequencyType: 'daily',
  targetPerDay: 1,
  streak: 3,
  longestStreak: 5,
  totalCompletions: 30,
  completionHistory: {},
  active: true,
  createdAt: '2026-01-01T00:00:00Z',
};

describe('migrateV21ToV22', () => {
  it('converts a daily RecurringTask into a daily Habit', () => {
    const result = migrateV21ToV22({
      habits: [],
      recurringTasks: [
        {
          id: 'rt_daily',
          name: 'Stretch',
          frequency: 'daily',
          enabled: true,
          important: false,
          effort: 'quick',
          taskType: 'maintenance',
          createdAt: '2026-04-01T00:00:00Z',
        },
      ],
    });
    expect(result).not.toHaveProperty('recurringTasks');
    const habits = result.habits as Array<Record<string, unknown>>;
    expect(habits).toHaveLength(1);
    const habit = habits[0];
    expect(habit.id).toBe('habit_daily');
    expect(habit.name).toBe('Stretch');
    expect(habit.frequencyType).toBe('daily');
    expect(habit.targetPerDay).toBe(1);
    expect(habit.daysOfWeek).toBeUndefined();
    expect(habit.effort).toBe('medium');
    expect(habit.active).toBe(true);
  });

  it('converts a weekly RecurringTask preserving daysOfWeek', () => {
    const result = migrateV21ToV22({
      recurringTasks: [
        {
          id: 'rt_weekly',
          name: 'Long run',
          frequency: 'weekly',
          daysOfWeek: [0, 3, 6],
          enabled: true,
          important: false,
          effort: 'long',
          taskType: 'creative',
          createdAt: '2026-04-01T00:00:00Z',
        },
      ],
    });
    const habits = result.habits as Array<Record<string, unknown>>;
    const habit = habits[0];
    expect(habit.frequencyType).toBe('weekly');
    expect(habit.daysOfWeek).toEqual([0, 3, 6]);
    expect(habit.targetPerDay).toBeUndefined();
  });

  it('converts a weekly RecurringTask with no daysOfWeek to Saturday default', () => {
    const result = migrateV21ToV22({
      recurringTasks: [
        {
          id: 'rt_weekly_empty',
          name: 'Reflect',
          frequency: 'weekly',
          enabled: true,
          important: false,
          effort: 'medium',
          taskType: 'creative',
          createdAt: '2026-04-01T00:00:00Z',
        },
      ],
    });
    const habits = result.habits as Array<Record<string, unknown>>;
    expect((habits[0] as any).daysOfWeek).toEqual([6]);
  });

  it('converts monthly RecurringTask to a weekly Habit on dayOfMonth % 7', () => {
    const result = migrateV21ToV22({
      recurringTasks: [
        {
          id: 'rt_monthly_15',
          name: 'Pay rent',
          frequency: 'monthly',
          dayOfMonth: 15,
          enabled: true,
          important: true,
          effort: 'medium',
          taskType: 'tax',
          createdAt: '2026-04-01T00:00:00Z',
        },
      ],
    });
    const habits = result.habits as Array<Record<string, unknown>>;
    expect((habits[0] as any).frequencyType).toBe('weekly');
    expect((habits[0] as any).daysOfWeek).toEqual([15 % 7]); // 1 → Monday
  });

  it('falls back to Saturday for monthly with missing dayOfMonth', () => {
    const result = migrateV21ToV22({
      recurringTasks: [
        {
          id: 'rt_monthly_none',
          name: 'Review',
          frequency: 'monthly',
          enabled: true,
          important: false,
          effort: 'medium',
          taskType: 'creative',
          createdAt: '2026-04-01T00:00:00Z',
        },
      ],
    });
    const habits = result.habits as Array<Record<string, unknown>>;
    expect((habits[0] as any).daysOfWeek).toEqual([6]);
  });

  it('resolves linkedMainQuestId to that quest\'s seasonId when no direct linkedSeasonId is set', () => {
    const result = migrateV21ToV22({
      mainQuests: [{ id: 'q_1', seasonId: 'season_42' }],
      recurringTasks: [
        {
          id: 'rt_q_link',
          name: 'Post blog',
          frequency: 'weekly',
          daysOfWeek: [6],
          enabled: true,
          important: false,
          effort: 'medium',
          taskType: 'creative',
          linkedMainQuestId: 'q_1',
          createdAt: '2026-04-01T00:00:00Z',
        },
      ],
    });
    const habits = result.habits as Array<Record<string, unknown>>;
    expect((habits[0] as any).seasonId).toBe('season_42');
  });

  it('leaves seasonId undefined when the linked quest cannot be found', () => {
    const result = migrateV21ToV22({
      mainQuests: [],
      recurringTasks: [
        {
          id: 'rt_orphan',
          name: 'Orphan',
          frequency: 'weekly',
          daysOfWeek: [6],
          enabled: true,
          important: false,
          effort: 'medium',
          taskType: 'creative',
          linkedMainQuestId: 'q_missing',
          createdAt: '2026-04-01T00:00:00Z',
        },
      ],
    });
    const habits = result.habits as Array<Record<string, unknown>>;
    expect((habits[0] as any).seasonId).toBeUndefined();
  });

  it('prefers an explicit linkedSeasonId over linkedMainQuestId resolution', () => {
    const result = migrateV21ToV22({
      mainQuests: [{ id: 'q_1', seasonId: 'season_42' }],
      recurringTasks: [
        {
          id: 'rt_direct',
          name: 'Direct',
          frequency: 'weekly',
          daysOfWeek: [6],
          enabled: true,
          important: false,
          effort: 'medium',
          taskType: 'creative',
          linkedMainQuestId: 'q_1',
          linkedSeasonId: 'season_other',
          createdAt: '2026-04-01T00:00:00Z',
        },
      ],
    });
    const habits = result.habits as Array<Record<string, unknown>>;
    expect((habits[0] as any).seasonId).toBe('season_other');
  });

  it('strips habit.category from existing habits', () => {
    const result = migrateV21ToV22({
      habits: [{ ...baseHabit, category: 'health' }],
    });
    const habits = result.habits as Array<Record<string, unknown>>;
    expect(habits[0]).not.toHaveProperty('category');
  });

  it('maps habit.estimatedDuration to effort at boundaries', () => {
    const result = migrateV21ToV22({
      habits: [
        { ...baseHabit, id: 'h_a', estimatedDuration: 10 },
        { ...baseHabit, id: 'h_b', estimatedDuration: 20 },
        { ...baseHabit, id: 'h_c', estimatedDuration: 21 },
        { ...baseHabit, id: 'h_d', estimatedDuration: 75 },
        { ...baseHabit, id: 'h_e', estimatedDuration: 76 },
      ],
    });
    const habits = result.habits as Array<Record<string, unknown>>;
    expect(habits.map((h) => h.effort)).toEqual([
      'quick', // 10
      'quick', // 20
      'medium', // 21
      'medium', // 75
      'long',  // 76
    ]);
    for (const h of habits) {
      expect(h).not.toHaveProperty('estimatedDuration');
    }
  });

  it('strips customTask.sourceRecurringTaskId and generatedForDate', () => {
    const result = migrateV21ToV22({
      customTasks: [
        { id: 't1', name: 'A', sourceRecurringTaskId: 'rt_x', generatedForDate: '2026-05-01' },
      ],
      archivedTasks: [
        { id: 'at1', name: 'B', sourceRecurringTaskId: 'rt_y', generatedForDate: '2026-04-01' },
      ],
    });
    const t = (result.customTasks as Array<Record<string, unknown>>)[0];
    const at = (result.archivedTasks as Array<Record<string, unknown>>)[0];
    expect(t).not.toHaveProperty('sourceRecurringTaskId');
    expect(t).not.toHaveProperty('generatedForDate');
    expect(at).not.toHaveProperty('sourceRecurringTaskId');
    expect(at).not.toHaveProperty('generatedForDate');
  });

  it('is idempotent when run a second time', () => {
    const once = migrateV21ToV22({
      habits: [{ ...baseHabit, category: 'health', estimatedDuration: 30 }],
      recurringTasks: [
        {
          id: 'rt_z',
          name: 'Z',
          frequency: 'daily',
          enabled: true,
          important: false,
          effort: 'quick',
          taskType: 'maintenance',
          createdAt: '2026-04-01T00:00:00Z',
        },
      ],
    });
    const twice = migrateV21ToV22(once);
    // Second run: no recurringTasks key, habits unchanged, no new conversions added.
    expect(twice).not.toHaveProperty('recurringTasks');
    expect((twice.habits as unknown[]).length).toBe((once.habits as unknown[]).length);
  });

  it('handles non-object input', () => {
    expect(migrateV21ToV22(null)).toEqual({});
    expect(migrateV21ToV22(undefined)).toEqual({});
    expect(migrateV21ToV22('not an object')).toEqual({});
  });

  it('handles a blob with no recurringTasks (no throw)', () => {
    const clean = { habits: [baseHabit], mainQuests: [] };
    expect(() => migrateV21ToV22(clean)).not.toThrow();
    const result = migrateV21ToV22(clean);
    expect((result.habits as unknown[]).length).toBe(1);
  });
});
