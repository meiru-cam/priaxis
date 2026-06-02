import { describe, it, expect } from 'vitest';

import { createTestGameStore } from './helpers/create-test-store';

describe('reward generation reads from reward field', () => {
  it('parses task.reward not task.motivation', () => {
    const { store } = createTestGameStore({ persist: false });

    store.getState().addTask({
      name: 'Test task',
      important: false,
      effort: 'medium',
      taskType: 'tax',
      reward: 'drink 1 coffee',
      motivation: 'I want to feel alive in the mornings',
    } as any);

    const tasks = store.getState().entities.tasks;
    expect(tasks).toHaveLength(1);
    const taskId = tasks[0].id;

    store.getState().completeTask(taskId);

    const pool = store.getState().rewards.pool || [];
    const fromThisTask = pool.filter((s) => s.sourceType === 'task' && s.sourceId === taskId);
    expect(fromThisTask.length).toBeGreaterThanOrEqual(1);
    expect(fromThisTask[0].verb).toBe('drink');
    expect(fromThisTask[0].object).toContain('coffee');
  });
});
