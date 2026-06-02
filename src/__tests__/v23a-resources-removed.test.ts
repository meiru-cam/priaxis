import { describe, it, expect } from 'vitest';
import { createTestGameStore } from './helpers/create-test-store';

describe('v23a — resources/energy removed', () => {
  it('store has no resources/resourceLogs and no updateEnergy', () => {
    const { store } = createTestGameStore({ persist: false });
    const state = store.getState() as unknown as Record<string, unknown>;
    expect(state).not.toHaveProperty('resources');
    expect(state).not.toHaveProperty('resourceLogs');
    expect(state.updateEnergy).toBeUndefined();
  });

  it('completing a task does not throw without the energy subsystem', () => {
    const { store } = createTestGameStore({ persist: false });
    const id = store.getState().addTask({ name: 'T', effort: 'medium', important: false } as never);
    store.getState().startTask(id);
    expect(() => store.getState().completeTask(id, 'done')).not.toThrow();
    const task = store.getState().entities.tasks.find((t) => t.id === id);
    expect(task?.status).toBe('completed');
  });
});
