/**
 * Game Store - Core game data management with Zustand
 *
 * All domain logic is split into slice files under ./slices/.
 * This file composes the slices and manages persistence + migration.
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { createStorageAdapter } from '../lib/storage';
import type { AppState } from '../types/app-state';
import type { GameStore } from './game-store-types';
import {
  STORAGE_KEY,
  DEFAULT_BELIEF_SYSTEM,
  DEFAULT_PERSONAL_SKILLS,
  DEFAULT_LORE_PROFILE,
} from './game-store-helpers';
import { CURRENT_VALUE_TAGS_BACKFILL_VERSION } from './slices/personal-skills-slice';
import { migrateGameState } from './migrate-game-state';
import {
  createTaskSlice,
  createQuestSlice,
  createSeasonSlice,
  createCategorySlice,
  createProgressSlice,
  createHabitSlice,
  createEventSlice,
  createExperienceSlice,
  createPersonalSkillsSlice,
  createTitleRewardSlice,
  createSystemSlice,
  setInitialStateRef,
} from './slices';

// ==================== Initial State ====================

const initialState: AppState = {
  entities: {
    tasks: [],
    quests: [],
    seasons: [],
    categories: [
      { id: 'career', name: '🚀 Career', nameEn: 'Career', icon: '🚀', color: '' },
      { id: 'curiosity', name: '🔭 Curiosity', nameEn: 'Curiosity', icon: '🔭', color: '' },
      { id: 'connect', name: '🤝 Connect', nameEn: 'Connect', icon: '🤝', color: '' },
      { id: 'finance', name: '💰 Finance', nameEn: 'Finance', icon: '💰', color: '' },
      { id: 'adventure', name: '🗺️ Adventure', nameEn: 'Adventure', icon: '🗺️', color: '' },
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
    skills: DEFAULT_PERSONAL_SKILLS,
    beliefs: DEFAULT_BELIEF_SYSTEM,
    lore: DEFAULT_LORE_PROFILE,
  },
  execution: {
    events: [],
    dailySnapshots: {},
  },
  rewards: {
    pool: [],
    dailyText: 'drink 1 milk tea',
    lastDailyDate: undefined,
    dailyThresholds: { creative: 1, maintenance: 2, habits: 1 },
  },
  system: {
    lastReset: new Date().toDateString(),
    version: 24,
  },
};

// Inject initialState into system slice for resetData()
setInitialStateRef(initialState);

// ==================== Store Creation ====================

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      // Compose all domain slices
      ...createTaskSlice(set, get),
      ...createQuestSlice(set, get),
      ...createSeasonSlice(set, get),
      ...createCategorySlice(set, get),
      ...createProgressSlice(set, get),
      ...createHabitSlice(set, get),
      ...createEventSlice(set, get),
      ...createExperienceSlice(set, get),
      ...createPersonalSkillsSlice(set, get),
      ...createTitleRewardSlice(set, get),
      ...createSystemSlice(set, get),
    } as unknown as GameStore),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => createStorageAdapter()),
      partialize: (state) => {
        // Only persist data, not actions — strip all functions
        const data: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(state)) {
          if (typeof value !== 'function') {
            data[key] = value;
          }
        }
        return data;
      },
      version: 24, // v23b: nested reshape — flat GameData → nested AppState (entities/archive/recurring/...)
      migrate: migrateGameState,
      onRehydrateStorage: () => (hydrated) => {
        if (!hydrated) return;
        // Recompute from the authoritative task state. Without this, quests
        // whose completed tasks were archived under the old (active-only)
        // rule keep a stale persisted progress until the next mutation.
        hydrated.recalculateAllQuestProgress();
        // CLI/MCP task completions bypass the slice's daily-reward hook.
        // Re-evaluate on every boot so a "meaningful day" still mints its sticker.
        hydrated.triggerDailyRewardCheck();

        // 2026-05-10: one-shot skill backfill if not yet done.
        // See docs/superpowers/specs/2026-05-10-skills-foundation.md §7.
        if (hydrated.profile.skills && !hydrated.profile.skills.legacyArchived) {
          // Mark archived FIRST so a failure doesn't loop on next reload.
          hydrated.markBackfillDone();
          // Run backfill async; do not block hydration.
          import('../lib/quest-skill-backfill').then(({ backfillQuestSkills }) => {
            backfillQuestSkills({
              quests: hydrated.entities.quests,
              seasons: hydrated.entities.seasons,
              updateQuest: hydrated.updateQuest,
              registryNames: hydrated.profile.skills.registry.map((s) => s.name),
              gapMs: 100,
            }).then(({ classifiedCount, attempted }) => {
              if (classifiedCount > 0) {
                hydrated.createEvent({
                  type: 'quests.backfilled',
                  entity: { type: 'system', id: 'backfill', name: 'skill-backfill' },
                  details: { count: classifiedCount, attempted },
                });
              }
            });
          });
        }

        // 2026-05-16: version-gated valueTag backfill. Skills registry first
        // so it carries the latest classifier output, then historical
        // skill.xp.v2 events re-resolve details.value off the updated registry
        // so Quarter/Year value charts pick up the fix.
        const priorVersion = hydrated.profile.skills?.valueTagsBackfillVersion ?? 0;
        if (priorVersion < CURRENT_VALUE_TAGS_BACKFILL_VERSION) {
          hydrated.backfillValueTags();
          hydrated.backfillEventValueTags();
        }
      },
    }
  )
);

// Dev-only: expose store on window for console debugging.
// Usage: useGameStore.getState().triggerDailyRewardCheck()
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { useGameStore: typeof useGameStore }).useGameStore = useGameStore;
}
