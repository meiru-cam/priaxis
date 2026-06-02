/**
 * Progress Slice - Progress propagation and recalculation
 */

import type { SliceCreator } from '../game-store-types';
import { usePlannerStore } from '../planner-store';

export const createProgressSlice: SliceCreator = (set, get) => ({
    recalculateQuestProgress: (questId: string) => {
        const state = get();
        const quest = state.entities.quests.find((q) => q.id === questId);
        if (!quest) return;

        // Include archived tasks so completed-then-archived tasks still count
        // toward the quest's lifetime progress. Without this, archiving a
        // completed task shrinks the denominator and progress collapses to 0.
        const allLinkedTasks = [...state.entities.tasks, ...state.archive.tasks].filter(
            (t) => t.linkedMainQuestId === questId
        );

        const completedCount = allLinkedTasks.filter((t) => t.completed).length;
        const totalCount = allLinkedTasks.length;
        const autoProgress = totalCount > 0
            ? Math.round((completedCount / totalCount) * 100)
            : 0;

        // Update quest with new progress
        set((state) => ({
            entities: {
                ...state.entities,
                quests: state.entities.quests.map((q) =>
                q.id === questId
                    ? {
                        ...q,
                        progressTracking: {
                            mode: q.progressTracking?.mode || 'auto',
                            linkedTasksCount: totalCount,
                            completedTasksCount: completedCount,
                            autoProgress,
                            manualProgress: q.progressTracking?.manualProgress || 0,
                            lastAIQualityCheck: q.progressTracking?.lastAIQualityCheck,
                            aiQualityScore: q.progressTracking?.aiQualityScore,
                        },
                        progress:
                            q.progressTracking?.mode === 'manual'
                                ? q.progress
                                : autoProgress,
                    }
                    : q
                ),
            },
        }));

        // Emit progress event
        usePlannerStore.getState().addEvent(
            'quest.progress_updated',
            { type: 'quest', id: questId, name: quest.title },
            { autoProgress, completedCount, totalCount, linkedSeasonId: quest.seasonId },
            { source: 'system', importance: 'low' }
        );
    },

    propagateProgressUp: (taskId: string) => {
        const state = get();
        const task = state.entities.tasks.find((t) => t.id === taskId);
        if (!task) return;

        // If task is linked to a quest, recalculate quest progress
        if (task.linkedMainQuestId) {
            get().recalculateQuestProgress(task.linkedMainQuestId);
        }
    },

    // Single-pass batch recalc. The per-id `recalculateQuestProgress` fires a
    // planner event + does a whole-store `set()` per quest; running it in a
    // loop over N quests is O(N) reflows on every boot. Here we compute all
    // counts once, then write the entire `mainQuests` array in one `set()` —
    // and preserve object identity for quests whose progress didn't change, so
    // downstream React.memo / selector consumers skip re-rendering.
    recalculateAllQuestProgress: () => {
        const state = get();
        const counts = new Map<string, { completed: number; total: number }>();
        const allTasks = [...(state.entities.tasks || []), ...(state.archive.tasks || [])];
        for (const task of allTasks) {
            const qid = task.linkedMainQuestId;
            if (!qid) continue;
            const c = counts.get(qid) || { completed: 0, total: 0 };
            c.total += 1;
            if (task.completed) c.completed += 1;
            counts.set(qid, c);
        }

        set((s) => ({
            entities: {
                ...s.entities,
                quests: s.entities.quests.map((q) => {
                const c = counts.get(q.id) || { completed: 0, total: 0 };
                const autoProgress = c.total > 0
                    ? Math.round((c.completed / c.total) * 100)
                    : 0;
                const manualMode = q.progressTracking?.mode === 'manual';
                const nextProgress = manualMode ? q.progress : autoProgress;
                const pt = q.progressTracking;
                if (
                    q.progress === nextProgress &&
                    pt?.linkedTasksCount === c.total &&
                    pt?.completedTasksCount === c.completed &&
                    pt?.autoProgress === autoProgress
                ) {
                    return q;
                }
                return {
                    ...q,
                    progressTracking: {
                        mode: pt?.mode || 'auto',
                        linkedTasksCount: c.total,
                        completedTasksCount: c.completed,
                        autoProgress,
                        manualProgress: pt?.manualProgress || 0,
                        lastAIQualityCheck: pt?.lastAIQualityCheck,
                        aiQualityScore: pt?.aiQualityScore,
                    },
                    progress: nextProgress,
                };
                }),
            },
        }));
    },

    refreshTaskImportance: () => {
        const state = get();
        const mainQuests = state.entities.quests || [];
        const seasons = state.entities.seasons || [];

        // Update importance for all tasks based on their linked quests/chapters/seasons
        const updatedTasks = (state.entities.tasks || []).map((task) => {
            let newImportant = task.important;

            if (task.linkType === 'mainQuest' && task.linkedMainQuestId) {
                const linkedQuest = mainQuests.find((q) => q.id === task.linkedMainQuestId);
                if (linkedQuest) {
                    newImportant = linkedQuest.important;
                }
            } else if (task.linkType === 'season' && task.linkedSeasonId) {
                const season = seasons.find(s => s.id === task.linkedSeasonId);
                if (season && season.important != null) {
                    newImportant = season.important;
                }
            }

            if (task.important !== newImportant) {
                return { ...task, important: newImportant };
            }
            return task;
        });

        set((s) => ({ entities: { ...s.entities, tasks: updatedTasks } }));
    },
});
