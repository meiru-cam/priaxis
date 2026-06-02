import { describe, it, expect } from 'vitest';
import { createTestGameStore, createMemoryStorage } from '../../src/__tests__/helpers/create-test-store';
import { migrateGameState } from '../../src/stores/migrate-game-state';
import { STORAGE_KEY } from '../../src/stores/helpers/defaults';

describe('Persistence & Migration', () => {
  describe('Round-trip persistence', () => {
    it('state changes write to in-memory storage and survive rehydration', async () => {
      const sharedStorage = createMemoryStorage();

      const { store: store1 } = createTestGameStore({ storage: sharedStorage });

      store1.getState().addTask({
        name: 'Persist me',
        important: true,
        effort: 'quick',
        taskType: 'creative',
      });

      // Wait for persist middleware to flush
      await new Promise((r) => setTimeout(r, 50));

      const storedRaw = sharedStorage.getItem(STORAGE_KEY);
      expect(storedRaw).not.toBeNull();

      const stored = JSON.parse(storedRaw!);
      expect(stored.state.entities.tasks).toHaveLength(1);
      expect(stored.state.entities.tasks[0].name).toBe('Persist me');
    });
  });

  describe('Migration v0 effort mapping', () => {
    it('maps tiny to quick (tiny→light v0, light→quick v14)', () => {
      const state = {
        customTasks: [
          { id: 'task1', name: 'T1', effort: 'tiny', taskType: 'creative', importance: 'medium', status: 'todo', completed: false, createdAt: new Date().toISOString() },
        ],
        // recurringTasks are migrated into habits by v22 — covered separately in v22.test.ts.
        archivedTasks: [],
        mainQuests: [],
        resources: { time: { total: 0 }, money: { balance: 0, monthlyIncome: 0, monthlyBudget: 0, monthlySpent: 0, monthlyNet: 0, currentMonth: '2026-04' }, energy: { current: 80, lastUpdate: new Date().toISOString(), lastSleepRecord: null } },
        financialRecords: [],
      };

      const migrated = migrateGameState(state, 0);

      expect(migrated.entities.tasks[0].effort).toBe('quick');
    });

    it('maps moderate to medium (v0 mapping, unchanged by v14)', () => {
      const state = {
        customTasks: [
          { id: 'task1', name: 'T1', effort: 'moderate', taskType: 'creative', importance: 'medium', status: 'todo', completed: false, createdAt: new Date().toISOString() },
        ],
        recurringTasks: [],
        archivedTasks: [],
        mainQuests: [],
        resources: { time: { total: 0 }, money: { balance: 0, monthlyIncome: 0, monthlyBudget: 0, monthlySpent: 0, monthlyNet: 0, currentMonth: '2026-04' }, energy: { current: 80, lastUpdate: new Date().toISOString(), lastSleepRecord: null } },
        financialRecords: [],
      };

      const migrated = migrateGameState(state, 0);

      expect(migrated.entities.tasks[0].effort).toBe('medium');
    });

    it('maps massive to long (massive→heavy v0, heavy→long v14)', () => {
      const state = {
        customTasks: [
          { id: 'task1', name: 'T1', effort: 'massive', taskType: 'tax', importance: 'high', status: 'todo', completed: false, createdAt: new Date().toISOString() },
        ],
        recurringTasks: [],
        archivedTasks: [],
        mainQuests: [],
        resources: { time: { total: 0 }, money: { balance: 0, monthlyIncome: 0, monthlyBudget: 0, monthlySpent: 0, monthlyNet: 0, currentMonth: '2026-04' }, energy: { current: 80, lastUpdate: new Date().toISOString(), lastSleepRecord: null } },
        financialRecords: [],
      };

      const migrated = migrateGameState(state, 0);

      expect(migrated.entities.tasks[0].effort).toBe('long');
    });

    it('maps old valid effort values through v14 (light→quick, medium→medium, heavy→long)', () => {
      const state = {
        customTasks: [
          { id: 'task1', name: 'T1', effort: 'light', taskType: 'creative', importance: 'medium', status: 'todo', completed: false, createdAt: new Date().toISOString() },
          { id: 'task2', name: 'T2', effort: 'medium', taskType: 'creative', importance: 'medium', status: 'todo', completed: false, createdAt: new Date().toISOString() },
          { id: 'task3', name: 'T3', effort: 'heavy', taskType: 'creative', importance: 'medium', status: 'todo', completed: false, createdAt: new Date().toISOString() },
        ],
        recurringTasks: [],
        archivedTasks: [],
        mainQuests: [],
        resources: { time: { total: 0 }, money: { balance: 0, monthlyIncome: 0, monthlyBudget: 0, monthlySpent: 0, monthlyNet: 0, currentMonth: '2026-04' }, energy: { current: 80, lastUpdate: new Date().toISOString(), lastSleepRecord: null } },
        financialRecords: [],
      };

      const migrated = migrateGameState(state, 0);

      expect(migrated.entities.tasks[0].effort).toBe('quick');
      expect(migrated.entities.tasks[1].effort).toBe('medium');
      expect(migrated.entities.tasks[2].effort).toBe('long');
    });
  });

  describe('Migration strips legacy money fields', () => {
    it('removes legacy coins, resources.money, financialRecords, rewardPricing', () => {
      const state = {
        coins: 500,
        resources: {
          time: { total: 0 },
          money: { balance: 100 },
          energy: { current: 80, lastUpdate: new Date().toISOString(), lastSleepRecord: null },
        },
        customTasks: [],
        archivedTasks: [],
        mainQuests: [],
        financialRecords: [],
        rewardPricing: { eat: 1 },
      };

      const migrated = migrateGameState(state, 0);

      // v23a strips the entire `resources` subsystem, so resources.money is gone
      // along with it (a superset of the original money-only strip).
      expect((migrated as any).resources).toBeUndefined();
      expect((migrated as any).coins).toBeUndefined();
      expect((migrated as any).financialRecords).toBeUndefined();
      expect((migrated as any).rewardPricing).toBeUndefined();
    });
  });

  describe('Migration idempotency', () => {
    it('running migrate twice on v12 state produces same result', () => {
      const { store } = createTestGameStore({ persist: false });
      const currentState = store.getState();

      // Export data (get non-function fields)
      const exportedState: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(currentState)) {
        if (typeof value !== 'function') exportedState[key] = value;
      }

      const firstPass = migrateGameState(structuredClone(exportedState), 12);
      const secondPass = migrateGameState(structuredClone(firstPass), 12);

      expect(secondPass.skills).toEqual(firstPass.skills);
      expect(secondPass.worldState).toEqual(firstPass.worldState);
      expect(secondPass.progressionConfig).toEqual(firstPass.progressionConfig);
      expect(secondPass.titleCatalog).toEqual(firstPass.titleCatalog);
      expect(secondPass.orchestrationLog).toEqual(firstPass.orchestrationLog);
      expect(secondPass.rewardPricing).toEqual(firstPass.rewardPricing);
    });
  });
});
