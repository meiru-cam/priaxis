// tests/features/_smoke-factory.test.ts
import { describe, it, expect } from 'vitest';
import { createTestGameStore } from '../../src/__tests__/helpers/create-test-store';

describe('createTestGameStore smoke', () => {
  it('creates an isolated store with initial state', () => {
    const { store } = createTestGameStore();
    const state = store.getState();
    expect(typeof state.system.lastReset).toBe('string');
    expect(state.entities.tasks).toHaveLength(0);
    expect(typeof state.addTask).toBe('function');
    expect(typeof state.completeTask).toBe('function');
  });

  it('stores are isolated from each other', () => {
    const { store: storeA } = createTestGameStore();
    const { store: storeB } = createTestGameStore();

    storeA.getState().addTask({
      name: 'Store A task',
      important: false,
      effort: 'medium',
      taskType: 'creative',
    });

    expect(storeA.getState().entities.tasks).toHaveLength(1);
    expect(storeB.getState().entities.tasks).toHaveLength(0);
  });

  it('accepts overrides', () => {
    const { store } = createTestGameStore({
      overrides: { rewards: { pool: [], dailyText: 'custom reward', lastDailyDate: undefined } },
    });
    expect(store.getState().rewards.dailyText).toBe('custom reward');
  });
});
