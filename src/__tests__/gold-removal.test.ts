import { describe, it, expect } from 'vitest';

import { createTestGameStore } from './helpers/create-test-store';

describe('gold removal', () => {
  it('completing a task does not increase money balance', () => {
    const { store } = createTestGameStore({ persist: false });
    const balanceBefore = (store.getState() as unknown as { resources?: { money?: { balance?: number } } }).resources?.money?.balance ?? 0;

    store.getState().addTask({
      name: 'x',
      important: false,
      effort: 'medium',
      taskType: 'tax',
    } as any);

    const taskId = store.getState().entities.tasks.at(-1)?.id;
    expect(taskId).toBeTruthy();

    store.getState().completeTask(taskId!);

    const balanceAfter = (store.getState() as unknown as { resources?: { money?: { balance?: number } } }).resources?.money?.balance ?? 0;
    expect(balanceAfter).toBe(balanceBefore);
  });

  it('completing a habit does not increase money balance', () => {
    const { store } = createTestGameStore({ persist: false });

    store.getState().addHabit({
      name: 'Morning run',
      effort: 'medium',
      frequencyType: 'daily',
    } as any);

    const habitId = store.getState().recurring.habits.at(-1)?.id;
    expect(habitId).toBeTruthy();

    const balanceBefore = (store.getState() as unknown as { resources?: { money?: { balance?: number } } }).resources?.money?.balance ?? 0;

    store.getState().checkInHabit(habitId!);

    const balanceAfter = (store.getState() as unknown as { resources?: { money?: { balance?: number } } }).resources?.money?.balance ?? 0;
    expect(balanceAfter).toBe(balanceBefore);
  });
});
