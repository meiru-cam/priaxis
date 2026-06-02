/**
 * Test Store Factory
 *
 * Creates isolated GameStore instances with in-memory storage.
 * Each call returns a fresh store — no singleton, no cross-test leaks.
 *
 * Usage:
 *   const store = createTestGameStore();
 *   store.getState().addTask({ ... });
 *   expect(store.getState().entities.tasks).toHaveLength(1);
 */

import { createStore } from 'zustand/vanilla';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { AppState } from '../../types/app-state';
import type { GameStore } from '../../stores/game-store-types';
import { DEFAULT_DAILY_THRESHOLDS } from '../../lib/daily-reward-threshold';
import {
  STORAGE_KEY,
  DEFAULT_BELIEF_SYSTEM,
  DEFAULT_LORE_PROFILE,
} from '../../stores/game-store-helpers';
import {
  createTaskSlice,
  createQuestSlice,
  createSeasonSlice,
  createCategorySlice,
  createProgressSlice,
  createHabitSlice,
  createEventSlice,
  createExperienceSlice,
  createTitleRewardSlice,
  createSystemSlice,
  setInitialStateRef,
} from '../../stores/slices';

// ---------------------------------------------------------------------------
// In-memory storage adapter
// ---------------------------------------------------------------------------

export interface MemoryStorage {
  getItem: (name: string) => string | null;
  setItem: (name: string, value: string) => void;
  removeItem: (name: string) => void;
  /** Inspect raw stored data (test helper) */
  _store: Map<string, string>;
}

export function createMemoryStorage(): MemoryStorage {
  const store = new Map<string, string>();
  return {
    getItem: (name: string) => store.get(name) ?? null,
    setItem: (name: string, value: string) => store.set(name, value),
    removeItem: (name: string) => store.delete(name),
    _store: store,
  };
}

// ---------------------------------------------------------------------------
// Default initial state (matches game-store.ts exactly)
// ---------------------------------------------------------------------------

function buildInitialState(): AppState {
  return {
    entities: {
      tasks: [],
      quests: [],
      seasons: [],
      categories: [
        { id: 'career', name: '事业', nameEn: 'Career', icon: '🚀', color: '#3b82f6' },
        { id: 'explore', name: '探索', nameEn: 'Explore', icon: '🔭', color: '#10b981' },
        { id: 'connect', name: '联结', nameEn: 'Connect', icon: '🤝', color: '#f59e0b' },
        { id: 'finance', name: '理财', nameEn: 'Finance', icon: '💰', color: '#14b8a6' },
      ],
    },
    archive: {
      tasks: [],
      quests: [],
      habits: [],
      seasons: [],
    },
    recurring: {
      habits: [],
    },
    seasonRestart: {
      windows: [
        { id: 'restart_jan_1', monthDay: '01-01', label: 'New Year Restart', enabled: true },
        { id: 'restart_jun_18', monthDay: '06-18', label: 'Mid-Year Restart', enabled: true },
      ],
      log: [],
      archivePacks: [],
      lineage: [],
    },
    profile: {
      skills: { registry: [] },
      beliefs: structuredClone(DEFAULT_BELIEF_SYSTEM),
      lore: structuredClone(DEFAULT_LORE_PROFILE),
    },
    execution: {
      events: [],
      dailySnapshots: {},
    },
    rewards: {
      pool: [],
      dailyText: 'drink 1 milk tea',
      lastDailyDate: undefined,
      dailyThresholds: { ...DEFAULT_DAILY_THRESHOLDS },
    },
    system: {
      lastReset: new Date().toDateString(),
      version: 24,
    },
  };
}

// ---------------------------------------------------------------------------
// Factory options
// ---------------------------------------------------------------------------

export interface CreateTestGameStoreOptions {
  /** Override initial state fields */
  overrides?: Partial<AppState>;
  /** Provide a pre-built memory storage (for persistence tests) */
  storage?: MemoryStorage;
  /** Persist version number (default: 12) */
  version?: number;
  /** Whether to enable persist middleware (default: true) */
  persist?: boolean;
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export type TestGameStore = ReturnType<typeof createTestGameStore>;

export function createTestGameStore(opts: CreateTestGameStoreOptions = {}) {
  const memoryStorage = opts.storage ?? createMemoryStorage();
  const initialState = { ...buildInitialState(), ...opts.overrides };

  // Inject initialState into system slice so resetData() works
  setInitialStateRef(initialState);

  if (opts.persist === false) {
    // No persistence — pure vanilla store
    const store = createStore<GameStore>()((set, get) => ({
      ...initialState,
      ...createTaskSlice(set, get),
      ...createQuestSlice(set, get),
      ...createSeasonSlice(set, get),
      ...createCategorySlice(set, get),
      ...createProgressSlice(set, get),
      ...createHabitSlice(set, get),
      ...createEventSlice(set, get),
      ...createExperienceSlice(set, get),
      ...createTitleRewardSlice(set, get),
      ...createSystemSlice(set, get),
    } as unknown as GameStore));

    return { store, storage: memoryStorage };
  }

  // With persistence — mirrors game-store.ts exactly
  const store = createStore<GameStore>()(
    persist(
      (set, get) => ({
        ...initialState,
        ...createTaskSlice(set, get),
          ...createQuestSlice(set, get),
        ...createSeasonSlice(set, get),
        ...createCategorySlice(set, get),
        ...createProgressSlice(set, get),
          ...createHabitSlice(set, get),
        ...createEventSlice(set, get),
          ...createExperienceSlice(set, get),
        ...createTitleRewardSlice(set, get),
        ...createSystemSlice(set, get),
      } as unknown as GameStore),
      {
        name: STORAGE_KEY,
        storage: createJSONStorage(() => memoryStorage),
        partialize: (state) => {
          const data: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(state)) {
            if (typeof value !== 'function') {
              data[key] = value;
            }
          }
          return data;
        },
        version: opts.version ?? 12,
      },
    ),
  );

  return { store, storage: memoryStorage };
}
