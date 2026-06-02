/**
 * Game Store Types - Shared types for store slices
 */

import type { BeliefSystemMode, GameData } from '../types/game-data';
import type { AppState } from '../types/app-state';
import type { CustomTask, MainQuest, Season, Habit, Category, RewardSticker, ReviewDetails } from '../types/task';
import type { GameEvent, CreateEventParams } from '../types/event';
import type { PersonalSkillsSlice } from './slices/personal-skills-slice';
import type { DailyThresholds } from '../lib/daily-reward-threshold';

// ==================== Actions Interface ====================

export interface GameActions {
    // Tasks
    addTask: (task: Omit<CustomTask, 'id' | 'createdAt' | 'completed' | 'status'>) => string;
    updateTask: (id: string, updates: Partial<CustomTask>) => void;
    deleteTask: (id: string) => void;
    startTask: (id: string) => void;
    completeTask: (
        id: string,
        review?: string,
        actualEnergyCost?: number,
        actualTimeCost?: number,
        reviewSatisfaction?: number,
        reviewDetails?: ReviewDetails
    ) => void;
    archiveTask: (id: string) => void;
    unarchiveTask: (id: string) => void;
    clearArchivedTasks: () => void;

    // Main Quests
    addQuest: (quest: Omit<MainQuest, 'id' | 'createdAt'>) => string;
    updateQuest: (id: string, updates: Partial<MainQuest>) => void;
    deleteQuest: (id: string) => void;
    archiveQuest: (id: string) => void;
    unarchiveQuest: (id: string) => void;
    updateArchivedQuest: (id: string, updates: Partial<MainQuest>) => void;
    convertTaskToQuest: (taskId: string) => string | null;
    fireQuestCompletionEffects: (questId: string) => void;

    // Seasons
    addSeason: (season: Omit<Season, 'id' | 'createdAt'>) => string;
    updateSeason: (id: string, updates: Partial<Season>) => void;
    deleteSeason: (id: string) => void;
    fireSeasonCompletionEffects: (seasonId: string) => void;
    setRestartWindows: (windows: GameData['restartWindows']) => void;
    addRestartExecutionLog: (entry: Omit<GameData['restartExecutionLog'][number], 'id'>) => void;
    addSeasonArchivePack: (pack: Omit<GameData['seasonArchivePacks'][number], 'id' | 'archivedAt'>) => string;
    addSeasonLineage: (lineage: Omit<GameData['seasonLineage'][number], 'id' | 'createdAt'>) => string;

    // Categories
    addCategory: (category: Omit<Category, 'id'>) => void;
    updateCategory: (id: string, updates: Partial<Category>) => void;
    deleteCategory: (id: string) => void;

    // Progress propagation
    recalculateQuestProgress: (questId: string) => void;
    recalculateAllQuestProgress: () => void;
    propagateProgressUp: (taskId: string) => void;
    refreshTaskImportance: () => void;

    // Habits
    addHabit: (habit: Omit<Habit, 'id' | 'createdAt' | 'streak' | 'longestStreak' | 'totalCompletions' | 'completionHistory'>) => string;
    updateHabit: (id: string, updates: Partial<Habit>) => void;
    deleteHabit: (id: string) => void;
    archiveHabit: (id: string) => void;
    unarchiveHabit: (id: string) => void;
    reorderHabits: (dragId: string, targetId: string, archived?: boolean) => void;
    checkInHabit: (id: string) => void;
    backfillHabit: (id: string, date: string, completed: boolean) => void;

    // Events
    createEvent: (params: CreateEventParams) => GameEvent;
    updateEventAnalysis: (eventId: string, analysis: GameEvent['analysis']) => void;
    backfillEventValueTags: () => void;

    // Belief system
    setBeliefMode: (mode: BeliefSystemMode) => void;
    setProfileBeliefs: (beliefs: string[]) => void;

    // Rewards
    redeemRewardSticker: (id: string) => { success: boolean; reason?: 'not_found' };
    restoreRewardSticker: (id: string) => { success: boolean; reason?: 'not_found' };
    deleteRewardSticker: (id: string) => void;
    updateRewardStickerPosition: (id: string, x: number, y: number, zIndex?: number) => void;
    updateRewardStickerData: (id: string, updates: Partial<Pick<RewardSticker, 'rawText' | 'verb' | 'object' | 'quantity' | 'unit' | 'emoji'>>) => void;
    randomizeRewardBoardLayout: () => void;

    // System
    checkDailyReset: () => void;
    checkQuestUnlocks: () => void;
    setDailyRewardText: (value: string) => void;
    setDailyThresholds: (thresholds: DailyThresholds) => void;
    triggerDailyRewardCheck: () => void;

    // Data management
    loadFromJSON: (data: Partial<AppState>) => void;
    exportData: () => AppState;
    resetData: () => void;
}

// ==================== Store Type ====================

export type GameStore = AppState & GameActions & PersonalSkillsSlice;

// ==================== Slice Creator Type ====================

/** All slices share the same set/get signature. */
export type SliceCreator<T = Record<string, unknown>> = (
    set: (partial: Partial<GameStore> | ((state: GameStore) => Partial<GameStore>)) => void,
    get: () => GameStore,
) => T;
