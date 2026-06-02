/**
 * System Slice - Daily reset, quest unlocks, data management
 */


import type { DailyCompletionSnapshot } from '../../types/game-data';
import type { AppState } from '../../types/app-state';
import type { GameStore, SliceCreator } from '../game-store-types';
import type { DailyThresholds } from '../../lib/daily-reward-threshold';
import { getEffectiveSeasonStatus } from '../../lib/hierarchy-status';
import {
    parseLegacyDayString,
    toDateKey,
    computeDailySnapshotFromState,
    normalizeStoreData,
} from '../game-store-helpers';
import { evaluateDailyReward } from '../helpers/daily-reward-trigger';
import { emitEntityEvent } from '../../lib/telemetry/emit';

export const createSystemSlice: SliceCreator = (set, get) => ({
    checkDailyReset: () => {
        const today = new Date().toDateString();
        const state = get();
        const todayDate = new Date();
        todayDate.setHours(0, 0, 0, 0);
        const lastResetDate = parseLegacyDayString(state.system.lastReset);
        const nextSnapshots: Record<string, DailyCompletionSnapshot> = {
            ...(state.execution.dailySnapshots || {}),
        };

        if (lastResetDate) {
            const cursor = new Date(lastResetDate);
            while (cursor < todayDate) {
                const dayKey = toDateKey(cursor);
                nextSnapshots[dayKey] = computeDailySnapshotFromState(state, dayKey);
                cursor.setDate(cursor.getDate() + 1);
            }
        } else {
            const yesterday = new Date(todayDate);
            yesterday.setDate(yesterday.getDate() - 1);
            const dayKey = toDateKey(yesterday);
            nextSnapshots[dayKey] = computeDailySnapshotFromState(state, dayKey);
        }

        if (state.system.lastReset !== today) {
            // Habit streaks are derived from completionHistory on read now, so the
            // day-boundary no longer rewrites any cached streak field.
            set((s) => ({
                system: { ...s.system, lastReset: today },
                execution: { ...s.execution, dailySnapshots: nextSnapshots },
            }));
        } else {
            set((s) => ({
                execution: { ...s.execution, dailySnapshots: nextSnapshots },
            }));
        }

        // Check for quest unlocks
        get().checkQuestUnlocks();

        // Recalculate all quest progress on page load (fixes historical data)
        get().recalculateAllQuestProgress();
    },

    checkQuestUnlocks: () => {
        const state = get();
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // 1. Check Main Quest Unlocks
        const updatedQuests = state.entities.quests.map(quest => {
            if (quest.status !== 'locked' || !quest.unlockTime) {
                return quest;
            }

            const match = quest.unlockTime.match(/^(\d{4})-(\d{2})-(\d{2})$/);
            if (!match) return quest;

            const [, year, month, day] = match.map(Number);
            const unlockDate = new Date(year, month - 1, day);
            unlockDate.setHours(0, 0, 0, 0);

            if (today >= unlockDate) {
                console.log(`[checkQuestUnlocks] Unlocking quest: ${quest.title}`);
                return { ...quest, status: 'active' as const };
            }

            return quest;
        });

        // 2. Check Season StartDate Lock/Unlock
        const seasonStatusUpdated = state.entities.seasons.map((season) => {
            const effective = getEffectiveSeasonStatus(season, today);
            if (season.status === effective) return season;
            return { ...season, status: effective };
        });

        // Only update if there were changes
        const hasQuestChanges = updatedQuests.some((q, i) => q.status !== state.entities.quests[i].status);
        const hasSeasonChanges = seasonStatusUpdated.some((s, i) => s !== state.entities.seasons[i]);

        if (hasQuestChanges || hasSeasonChanges) {
            set((s) => ({
                entities: {
                    ...s.entities,
                    quests: hasQuestChanges ? updatedQuests : s.entities.quests,
                    seasons: hasSeasonChanges ? seasonStatusUpdated : s.entities.seasons,
                },
            }));
        }
    },

    setDailyRewardText: (value: string) => {
        set((s) => ({ rewards: { ...s.rewards, dailyText: value } }));
    },

    setDailyThresholds: (thresholds: DailyThresholds) => {
        set((s) => ({ rewards: { ...s.rewards, dailyThresholds: thresholds } }));
    },

    loadFromJSON: (data: Partial<AppState>) => {
        set((state) => normalizeStoreData(state, data) as Partial<GameStore>);
        get().recalculateAllQuestProgress();
        get().triggerDailyRewardCheck();
    },

    // Re-runs the "meaningful day" evaluator and pushes the daily reward sticker(s)
    // if today qualifies and none has fired yet. Idempotent — `evaluateDailyReward`
    // returns [] if `lastDailyRewardDate === today`. Called from the bridge SSE
    // listener so CLI/MCP-driven task completions (which bypass `completeTask`)
    // still trigger the reward.
    triggerDailyRewardCheck: () => {
        const dailyStickers = evaluateDailyReward(get());
        if (dailyStickers.length === 0) return;
        set((state) => ({
            rewards: {
                ...state.rewards,
                pool: [...dailyStickers, ...(state.rewards.pool || [])],
                lastDailyDate: toDateKey(new Date()),
            },
        }));
        for (const sticker of dailyStickers) {
            emitEntityEvent(
                'user',
                { type: 'reward', id: sticker.id, name: sticker.rawText },
                'created',
                { provenance: { source: 'daily', aiSuggested: false } },
            );
        }
    },

    exportData: () => {
        const state = get();
        // Strip all action functions, keep only data
        const data: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(state)) {
            if (typeof value !== 'function') {
                data[key] = value;
            }
        }
        return data as unknown as AppState;
    },

    resetData: () => {
        set(initialState as Partial<GameStore>);
    },
});

// Re-export initialState reference for resetData — this will be injected by game-store.ts
let initialState: AppState;
export function setInitialStateRef(state: AppState) {
    initialState = state;
}
