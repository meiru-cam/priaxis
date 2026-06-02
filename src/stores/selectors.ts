import type { GameStore } from './game-store-types';

// Phase D (Task 17): bodies read the nested AppState shape. Signatures unchanged.

export const selectTasks = (s: GameStore) => s.entities.tasks;
export const selectArchivedTasks = (s: GameStore) => s.archive.tasks;
export const selectQuests = (s: GameStore) => s.entities.quests;
export const selectArchivedQuests = (s: GameStore) => s.archive.quests;
export const selectActiveSeasons = (s: GameStore) => s.entities.seasons;
export const selectSeasonHistory = (s: GameStore) => s.archive.seasons;
// WARNING: returns a NEW array each call. Do NOT pass directly to useGameStore()
// (causes an infinite "getSnapshot should be cached" re-render loop). In components,
// read selectActiveSeasons + selectSeasonHistory and combine in a useMemo. Safe for
// non-reactive callers (services) that invoke it once with an explicit state.
export const selectAllSeasons = (s: GameStore) => [...s.entities.seasons, ...s.archive.seasons];
export const selectCategories = (s: GameStore) => s.entities.categories;
export const selectHabits = (s: GameStore) => s.recurring.habits;
export const selectArchivedHabits = (s: GameStore) => s.archive.habits;
export const selectRewardPool = (s: GameStore) => s.rewards.pool;
export const selectDailyRewardText = (s: GameStore) => s.rewards.dailyText;
export const selectDailyThresholds = (s: GameStore) => s.rewards.dailyThresholds;
export const selectLastDailyRewardDate = (s: GameStore) => s.rewards.lastDailyDate;
export const selectEvents = (s: GameStore) => s.execution.events;
export const selectDailySnapshots = (s: GameStore) => s.execution.dailySnapshots;
export const selectRestartWindows = (s: GameStore) => s.seasonRestart.windows;
export const selectRestartLog = (s: GameStore) => s.seasonRestart.log;
export const selectSeasonArchivePacks = (s: GameStore) => s.seasonRestart.archivePacks;
export const selectSeasonLineage = (s: GameStore) => s.seasonRestart.lineage;
export const selectPersonalSkills = (s: GameStore) => s.profile.skills;
export const selectBeliefSystem = (s: GameStore) => s.profile.beliefs;
export const selectLoreProfile = (s: GameStore) => s.profile.lore;
export const selectLastReset = (s: GameStore) => s.system.lastReset;
