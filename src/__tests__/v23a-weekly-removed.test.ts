import { describe, it, expect } from 'vitest';
import { createTestGameStore } from './helpers/create-test-store';

describe('v23a — WeeklyGoals removed', () => {
  it('store has no weeklyGoals field and no weekly-goal actions', () => {
    const { store } = createTestGameStore({ persist: false });
    const state = store.getState() as unknown as Record<string, unknown>;
    expect(state).not.toHaveProperty('weeklyGoals');
    expect(state).not.toHaveProperty('archivedWeeklyGoals');
    expect(state.addWeeklyGoal).toBeUndefined();
    expect(state.archiveWeeklyGoal).toBeUndefined();
  });
});
