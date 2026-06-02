/**
 * Task Slice - Task CRUD, completion with XP/energy/gold, archiving
 */

import type { CustomTask, Effort, ReviewDetails, RewardSticker } from '../../types/task';
import type { SliceCreator } from '../game-store-types';
import { createPrefixedId } from '../../lib/id';
import { parseRewardTexts } from '../../lib/reward-parser';
import { autoMapRewardEmoji } from '../../features/rewards/lib/reward-emoji-map';
import { evaluateDailyReward } from '../helpers/daily-reward-trigger';
import { normalizeLoggedTimeToMinutes } from '../../lib/focus-time';
import { usePlannerStore } from '../planner-store';
import {
    createStickerPlacement,
    toDateKey,
} from '../game-store-helpers';
import { appendNameToDod, removeNameFromDod, renameNameInDod } from '../helpers/dod-sync';
import { emitEntityEvent } from '../../lib/telemetry/emit';
import { computeDiff } from '../../lib/telemetry/diff';

const TASK_TRACKED = [
    'name', 'description', 'important', 'effort', 'taskType', 'deadline',
    'status', 'linkedMainQuestId', 'linkedQuestId', 'linkedSeasonId', 'seasonId',
] as const;

const generateId = (prefix: string) => createPrefixedId(prefix, 9);

const EFFORT_COEFFICIENTS: Record<Effort, number> = { quick: 0.9, medium: 1.1, long: 1.3 };

// Reverse DoD sync helpers — keep `quest.definitionOfDone` in lock-step with
// the names of linked active tasks. We write directly via `set` (not via
// `updateQuest`) so we don't re-trigger the forward DoD→tasks sync. The pure
// helpers in `dod-sync.ts` return `null` on no-op, which makes these idempotent
// when the forward sync already updated the DoD before calling addTask/etc.
type SetFn = Parameters<SliceCreator>[0];
type GetFn = Parameters<SliceCreator>[1];

function applyDodChange(set: SetFn, questId: string, newDod: string) {
    set((state) => ({
        entities: {
            ...state.entities,
            quests: state.entities.quests.map((q) =>
                q.id === questId ? { ...q, definitionOfDone: newDod } : q,
            ),
        },
    }));
}

function warnMissingQuest(op: string, questId: string, name: string) {
    console.warn(`[DoD sync] ${op} skipped — quest ${questId} not found (task name: "${name}")`);
}

function syncDodAppend(set: SetFn, get: GetFn, questId: string, name: string) {
    const quest = get().entities.quests.find((q) => q.id === questId);
    if (!quest) {
        warnMissingQuest('append', questId, name);
        return;
    }
    const next = appendNameToDod(quest.definitionOfDone, name);
    if (next !== null) applyDodChange(set, questId, next);
}

function syncDodRemove(set: SetFn, get: GetFn, questId: string, name: string) {
    const quest = get().entities.quests.find((q) => q.id === questId);
    if (!quest) {
        warnMissingQuest('remove', questId, name);
        return;
    }
    const next = removeNameFromDod(quest.definitionOfDone, name);
    if (next !== null) applyDodChange(set, questId, next);
}

function syncDodRename(set: SetFn, get: GetFn, questId: string, oldName: string, newName: string) {
    const quest = get().entities.quests.find((q) => q.id === questId);
    if (!quest) {
        warnMissingQuest('rename', questId, oldName);
        return;
    }
    const next = renameNameInDod(quest.definitionOfDone, oldName, newName);
    if (next !== null) applyDodChange(set, questId, next);
}

export const createTaskSlice: SliceCreator = (set, get) => ({
    addTask: (taskData: Omit<CustomTask, 'id' | 'createdAt' | 'completed' | 'status'>) => {
        const id = generateId('task');
        const newTask: CustomTask = {
            ...taskData,
            id,
            createdAt: new Date().toISOString(),
            completed: false,
            status: 'todo',
        };

        set((state) => ({
            entities: { ...state.entities, tasks: [...state.entities.tasks, newTask] },
        }));

        emitEntityEvent('user', { type: 'task', id, name: newTask.name }, 'created');

        usePlannerStore.getState().addEvent(
            'task.created',
            { type: 'task', id, name: newTask.name },
            {
                linkedQuestId: newTask.linkedMainQuestId,
                linkedSeasonId: newTask.linkedSeasonId || newTask.seasonId,
                important: newTask.important,
            },
            { source: 'user', importance: 'low' }
        );

        // Auto-refresh importance if needed
        if (newTask.linkedMainQuestId || newTask.linkType === 'season') {
            get().refreshTaskImportance();
        }

        // Recompute linked quest's progressTracking counts. Honor both the
        // canonical linkedMainQuestId and the legacy linkedQuestId alias.
        const newTaskQuestId = newTask.linkedMainQuestId || newTask.linkedQuestId;
        if (newTaskQuestId) {
            get().recalculateQuestProgress(newTaskQuestId);
            // Reverse DoD sync: append the task name to the linked quest's DoD.
            // appendNameToDod returns null if the name is already present (idempotent
            // when called after the forward sync in updateQuest).
            syncDodAppend(set, get, newTaskQuestId, newTask.name);
        }

        return id;
    },

    updateTask: (id: string, updates: Partial<CustomTask>) => {
        const task = get().entities.tasks.find((t) => t.id === id);
        if (!task) return;

        if (updates.deadline && updates.deadline !== task.deadline) {
            usePlannerStore.getState().addEvent(
                'task.deadline_changed',
                { type: 'task', id, name: task.name },
                { previousDeadline: task.deadline, newDeadline: updates.deadline },
                { source: 'user', importance: 'medium' }
            );
            // Track postponement if deadline moved later
            if (task.deadline && updates.deadline > task.deadline) {
                usePlannerStore.getState().recordDeadlinePostpone(id);
            }
        }

        // Detect checklist tick completion (DoD progress)
        if (updates.checklist && task.checklist) {
            const oldCompleted = task.checklist.filter(item => item.completed).length;
            const newCompleted = updates.checklist.filter(item => item.completed).length;

            if (newCompleted > oldCompleted) {
                const linkedQuest = get().entities.quests.find((quest) => quest.id === (task.linkedMainQuestId || task.linkedQuestId));
                const linkedSeasonId = task.linkedSeasonId || task.seasonId || linkedQuest?.seasonId;
                console.log(`[updateTask] Checklist tick: ${oldCompleted} -> ${newCompleted} for task "${task.name}"`);
                get().createEvent({
                    type: 'task.checklist_tick',
                    entity: { type: 'task', id, name: task.name },
                    details: {
                        completedItems: newCompleted,
                        totalItems: updates.checklist.length,
                        newlyCompleted: newCompleted - oldCompleted
                    }
                });
                usePlannerStore.getState().addEvent(
                    'task.checklist_tick',
                    { type: 'task', id: task.id, name: task.name },
                    {
                        completedItems: newCompleted,
                        totalItems: updates.checklist.length,
                        newlyCompleted: newCompleted - oldCompleted,
                        linkedQuestId: task.linkedMainQuestId || task.linkedQuestId,
                        linkedSeasonId,
                    },
                    { source: 'user', importance: 'low' }
                );
            }
        }

        // Apply status sync if needed
        const finalUpdates = { ...updates };
        // Normalize link fields to avoid stale season/chapter/quest bindings.
        if (updates.linkType) {
            if (updates.linkType === 'none') {
                finalUpdates.linkedMainQuestId = undefined;
                finalUpdates.linkedQuestId = undefined;
                finalUpdates.linkedSeasonId = undefined;
                finalUpdates.seasonId = undefined;
            } else if (updates.linkType === 'mainQuest') {
                finalUpdates.linkedSeasonId = undefined;
                finalUpdates.seasonId = undefined;
            } else if (updates.linkType === 'season') {
                finalUpdates.linkedMainQuestId = undefined;
                finalUpdates.linkedQuestId = undefined;
                finalUpdates.seasonId = updates.linkedSeasonId ?? task.linkedSeasonId ?? task.seasonId;
            }
        }

        if (updates.status === 'completed') {
            finalUpdates.completed = true;
            if (!task.completedAt) {
                finalUpdates.completedAt = new Date().toISOString();
            }
        } else if (updates.status) {
            finalUpdates.completed = false;
            finalUpdates.completedAt = undefined;
        }

        // Honor both linkedMainQuestId and the legacy linkedQuestId alias for
        // older persisted tasks.
        const previousLinkedQuestId = task.linkedMainQuestId || task.linkedQuestId;

        set((state) => ({
            entities: {
                ...state.entities,
                tasks: state.entities.tasks.map((t) =>
                    t.id === id ? { ...t, ...finalUpdates } : t
                ),
            },
        }));

        {
            const diff = computeDiff(
                task as unknown as Record<string, unknown>,
                finalUpdates as unknown as Record<string, unknown>,
                TASK_TRACKED as unknown as readonly string[],
            );
            if (diff) emitEntityEvent('user', { type: 'task', id, name: task.name }, 'updated', { diff });
        }

        // Detect link changes via key presence so that an explicit `undefined`
        // (from linkType: 'none' or 'season') is treated as an unlink rather
        // than falling back to the previous id.
        const linkExplicitlyChanged =
            'linkedMainQuestId' in finalUpdates || 'linkedQuestId' in finalUpdates;
        const nextLinkedQuestId = linkExplicitlyChanged
            ? finalUpdates.linkedMainQuestId ?? finalUpdates.linkedQuestId
            : previousLinkedQuestId;

        const affectedQuestIds = new Set<string>();
        if (previousLinkedQuestId) affectedQuestIds.add(previousLinkedQuestId);
        if (nextLinkedQuestId) affectedQuestIds.add(nextLinkedQuestId);
        for (const qid of affectedQuestIds) {
            get().recalculateQuestProgress(qid);
        }

        // Reverse DoD sync.
        const oldName = task.name;
        const newName = finalUpdates.name ?? oldName;
        const linkChanged = previousLinkedQuestId !== nextLinkedQuestId;
        if (linkChanged) {
            if (previousLinkedQuestId) syncDodRemove(set, get, previousLinkedQuestId, oldName);
            if (nextLinkedQuestId) syncDodAppend(set, get, nextLinkedQuestId, newName);
        } else if (nextLinkedQuestId && newName !== oldName) {
            syncDodRename(set, get, nextLinkedQuestId, oldName, newName);
        }
    },

    deleteTask: (id: string) => {
        const task = get().entities.tasks.find((t) => t.id === id);
        if (!task) return;

        set((state) => ({
            entities: { ...state.entities, tasks: state.entities.tasks.filter((t) => t.id !== id) },
        }));

        emitEntityEvent('user', { type: 'task', id, name: task.name }, 'deleted', { snapshot: task });

        usePlannerStore.getState().addEvent(
            'task.deleted',
            { type: 'task', id, name: task.name },
            { linkedQuestId: task.linkedMainQuestId },
            { source: 'user', importance: 'low' }
        );

        // Recompute linked quest's progressTracking counts after removal.
        // Honor both linkedMainQuestId and the legacy linkedQuestId alias.
        const deletedTaskQuestId = task.linkedMainQuestId || task.linkedQuestId;
        if (deletedTaskQuestId) {
            get().recalculateQuestProgress(deletedTaskQuestId);
            syncDodRemove(set, get, deletedTaskQuestId, task.name);
        }
    },

    startTask: (id: string) => {
        const task = get().entities.tasks.find((t) => t.id === id);
        if (!task) return;

        set((state) => ({
            entities: {
                ...state.entities,
                tasks: state.entities.tasks.map((t) =>
                    t.id === id
                        ? { ...t, status: 'in_progress', startedAt: new Date().toISOString() }
                        : t
                ),
            },
        }));

        emitEntityEvent('user', { type: 'task', id, name: task.name }, 'started');
    },

    completeTask: (
        id: string,
        review?: string,
        actualEnergyCost?: number,
        actualTimeCost?: number,
        reviewSatisfaction?: number,
        reviewDetails?: ReviewDetails
    ) => {
        const task = get().entities.tasks.find((t) => t.id === id);
        if (!task) return;

        const completedAt = new Date().toISOString();
        let loggedFocusMinutes = normalizeLoggedTimeToMinutes(actualTimeCost);
        const pomodoroFocusMinutes = (task.pomodoroCount || 0) * 25;
        const taskTypeMultiplierMap: Record<string, number> = {
            creative: 1.7,
            tax: 1.3,
            maintenance: 0.8,
        };
        const taskTypeMultiplier = taskTypeMultiplierMap[task.taskType] || 1;

        // Support "fill either time or energy":
        const inferredTimeFromEnergy = (actualEnergyCost !== undefined && actualEnergyCost > 0 && loggedFocusMinutes <= 0)
            ? Math.round(actualEnergyCost * 7.5 * taskTypeMultiplier)
            : 0;
        if (loggedFocusMinutes <= 0 && inferredTimeFromEnergy > 0) {
            loggedFocusMinutes = inferredTimeFromEnergy;
        }

        const inferredBaseEnergyFromTime = (actualEnergyCost === undefined && loggedFocusMinutes > 0)
            ? Math.max(1, Math.round(loggedFocusMinutes / (7.5 * taskTypeMultiplier)))
            : undefined;
        const focusMinutesFromInput = Math.max(loggedFocusMinutes, pomodoroFocusMinutes);
        const effortEstimatedMinutesMap: Record<string, number> = {
            quick: 10, medium: 60, long: 120, light: 10, heavy: 120, tiny: 10, moderate: 60, massive: 120,
        };
        const taskTypeMinuteMultiplierMap: Record<string, number> = {
            creative: 1.25, tax: 1.0, maintenance: 0.75,
        };
        const estimatedFocusMinutes = focusMinutesFromInput > 0
            ? 0
            : Math.max(
                10,
                Math.round(
                    (effortEstimatedMinutesMap[task.effort as string] || 45) *
                    (taskTypeMinuteMultiplierMap[task.taskType] || 1)
                )
            );
        const focusMinutesToAdd = Math.max(focusMinutesFromInput, estimatedFocusMinutes);
        let baseEnergyCost = 0;

        if (actualEnergyCost !== undefined && actualEnergyCost >= 0) {
            baseEnergyCost = actualEnergyCost;
        } else if (inferredBaseEnergyFromTime !== undefined) {
            baseEnergyCost = inferredBaseEnergyFromTime;
        } else if (task.pomodoroCount && task.pomodoroCount > 0) {
            baseEnergyCost = task.pomodoroCount * 4;
        } else {
            const effortCostMap: Record<string, number> = {
                quick: 2, medium: 10, long: 30, light: 2, heavy: 30, tiny: 2, moderate: 10, massive: 30
            };
            baseEnergyCost = effortCostMap[task.effort as string] || 5;
        }

        // Task type coefficient
        const finalEnergyCost = Math.max(0, Math.ceil(baseEnergyCost * taskTypeMultiplier));

        const rewardText = task.reward?.trim();
        const parsedRewards = rewardText ? parseRewardTexts(rewardText) : [];
        const occupiedPositions = (get().rewards.pool || [])
            .filter((item) => item.status === 'available')
            .map((item) => ({ x: item.x, y: item.y }));
        const rewardStickers: RewardSticker[] = parsedRewards.map((parsed) => {
            const placement = createStickerPlacement(occupiedPositions);
            occupiedPositions.push({ x: placement.x, y: placement.y });
            return {
                id: generateId('reward'),
                rawText: parsed.rawText,
                verb: parsed.verb,
                object: parsed.object,
                quantity: parsed.quantity,
                unit: parsed.unit,
                emoji: autoMapRewardEmoji(parsed.object, parsed.verb),
                sourceId: task.id,
                sourceTaskName: task.name,
                sourceType: 'task',
                status: 'available',
                createdAt: completedAt,
                x: placement.x,
                y: placement.y,
                rotation: placement.rotation,
                zIndex: placement.zIndex,
            };
        });

        set((state) => {
            return {
                entities: {
                    ...state.entities,
                    tasks: state.entities.tasks.map((t) =>
                        t.id === id
                            ? {
                                ...t,
                                completed: true,
                                status: 'completed' as const,
                                completedAt,
                                review,
                                reviewSatisfaction,
                                reviewDetails,
                                actualCosts: {
                                    ...t.actualCosts,
                                    energy: finalEnergyCost,
                                    time: focusMinutesToAdd > 0
                                        ? focusMinutesToAdd
                                        : t.actualCosts?.time,
                                }
                            }
                            : t
                    ),
                },
                rewards: {
                    ...state.rewards,
                    pool: rewardStickers.length > 0 ? [...rewardStickers, ...(state.rewards.pool || [])] : (state.rewards.pool || []),
                },
            };
        });

        // Emit created telemetry for task-sourced reward stickers
        for (const sticker of rewardStickers) {
            emitEntityEvent(
                'user',
                { type: 'reward', id: sticker.id, name: sticker.rawText },
                'created',
                { provenance: { source: 'task', entityId: task.id, aiSuggested: false } },
            );
        }

        // Propagate progress up the hierarchy
        get().propagateProgressUp(id);

        // Daily reward trigger — compound "meaningful day" threshold
        {
            const dailyStickers = evaluateDailyReward(get());
            if (dailyStickers.length > 0) {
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
            }
        }

        // Simplified XP formula (2026-05-10): three multipliers, one clamp.
        // See docs/superpowers/specs/2026-05-10-skills-foundation.md §1.
        const baseXP = 8;
        const importanceCoef = task.important ? 1.3 : 1.0;
        const effortCoef = EFFORT_COEFFICIENTS[task.effort] ?? 1.1;
        const pomoCoef = 1 + 0.1 * (task.pomodoroCount ?? 0);
        const xpGain = Math.max(
            1,
            Math.min(40, Math.ceil(baseXP * importanceCoef * effortCoef * pomoCoef)),
        );

        // 2026-05-10: addExperience removed — state.experience has no UI consumer.
        // See docs/superpowers/specs/2026-05-10-skills-foundation.md §9.

        // Create completion event with XP factors for auditability
        get().createEvent({
            type: 'task.completed',
            entity: { type: 'task', id: task.id, name: task.name },
            details: {
                review,
                energyCost: finalEnergyCost,
                xpGain,
                xpFactors: { baseXP, importanceCoef, effortCoef, pomoCoef },
            },
        });

        emitEntityEvent('user', { type: 'task', id, name: task.name }, 'completed');
        const linkedQuest = get().entities.quests.find((quest) => quest.id === (task.linkedMainQuestId || task.linkedQuestId));
        const linkedSeasonId = task.linkedSeasonId || task.seasonId || linkedQuest?.seasonId;
        usePlannerStore.getState().addEvent(
            'task.completed',
            { type: 'task', id: task.id, name: task.name },
            {
                review,
                energyCost: finalEnergyCost,
                xpGain,
                linkedQuestId: task.linkedMainQuestId || task.linkedQuestId,
                linkedSeasonId,
            },
            { source: 'user', importance: 'medium' }
        );

        // 2026-05-10: replaced taskType-based skill paths with personal-skills registry.
        // See docs/superpowers/specs/2026-05-10-skills-foundation.md §4.
        // 2026-05-10: also dropped the updateStats(attributeDelta) block that
        // fed the six RPG attributes (life/intelligence/spirit/action/agility/charm).
        // state.stats writes from task completion are gone with taskTypeRules.
        const taggedSkills: string[] = linkedQuest?.skills ?? [];
        for (const skill of taggedSkills) {
            get().addSkillXP(skill, xpGain, { taskId: task.id, questId: linkedQuest?.id });
        }
    },

    archiveTask: (id: string) => {
        const task = get().entities.tasks.find((t) => t.id === id);
        if (!task) return;

        set((state) => ({
            entities: { ...state.entities, tasks: state.entities.tasks.filter((t) => t.id !== id) },
            archive: {
                ...state.archive,
                tasks: [
                    { ...task, archivedAt: new Date().toISOString() },
                    ...state.archive.tasks,
                ],
            },
        }));

        emitEntityEvent('user', { type: 'task', id, name: task.name }, 'archived');

        // Recalculate linked quest progress after archiving, and prune the
        // task name from the quest's DoD so the textual mirror stays in sync
        // with active linked tasks only.
        const archivedTaskQuestId = task.linkedMainQuestId || task.linkedQuestId;
        if (archivedTaskQuestId) {
            get().recalculateQuestProgress(archivedTaskQuestId);
            syncDodRemove(set, get, archivedTaskQuestId, task.name);
        }
    },

    unarchiveTask: (id: string) => {
        const task = get().archive.tasks.find((t) => t.id === id);
        if (!task) return;

        const { archivedAt, archiveReason, ...taskData } = task;

        const activeTask = {
            ...taskData,
            completed: false,
            completedAt: undefined,
            status: 'todo' as const,
        };

        set((state) => ({
            archive: { ...state.archive, tasks: state.archive.tasks.filter((t) => t.id !== id) },
            entities: { ...state.entities, tasks: [...state.entities.tasks, activeTask] },
        }));

        emitEntityEvent('user', { type: 'task', id, name: task.name }, 'unarchived');

        // Recalculate linked quest progress after unarchiving
        if (task.linkedMainQuestId) {
            get().recalculateQuestProgress(task.linkedMainQuestId);
        }
    },

    clearArchivedTasks: () => {
        set((state) => ({ archive: { ...state.archive, tasks: [] } }));
    },
});
