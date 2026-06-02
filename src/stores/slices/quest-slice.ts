/**
 * Quest Slice - Quest CRUD, archiving, conversion from task
 */

import type { MainQuest, RewardSticker } from '../../types/task';
import type { GameStore, SliceCreator } from '../game-store-types';
import { createPrefixedId } from '../../lib/id';
import { parseRewardTexts } from '../../lib/reward-parser';
import { autoMapRewardEmoji } from '../../features/rewards/lib/reward-emoji-map';
import { usePlannerStore } from '../planner-store';
import { classifyQuestSkills } from '../../lib/quest-skill-classifier';
import { SKILL_REGISTRY_CAP } from './personal-skills-slice';
import {
    createStickerPlacement,
    parseDefinitionOfDone,
} from '../game-store-helpers';
import { emitEntityEvent } from '../../lib/telemetry/emit';
import { computeDiff } from '../../lib/telemetry/diff';

const QUEST_TRACKED = ['title', 'definitionOfDone', 'status', 'important', 'deadline', 'seasonId', 'reward', 'context'] as const;

const generateId = (prefix: string) => createPrefixedId(prefix, 9);
const MAX_QUEST_DURATION_DAYS = 14;

const parseDateLike = (value?: string): Date | null => {
    if (!value) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [y, m, d] = value.split('-').map(Number);
        const localDate = new Date(y, m - 1, d);
        localDate.setHours(0, 0, 0, 0);
        return Number.isNaN(localDate.getTime()) ? null : localDate;
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return null;
    parsed.setHours(0, 0, 0, 0);
    return parsed;
};

const isQuestDurationWithinLimit = (
    startDate?: string,
    unlockTime?: string,
    deadline?: string
): boolean => {
    if (!deadline) return true;
    const end = parseDateLike(deadline);
    if (!end) return true;

    const start = parseDateLike(startDate) || parseDateLike(unlockTime);
    if (!start) return true;

    const diffDays = Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
    return diffDays >= 0 && diffDays <= MAX_QUEST_DURATION_DAYS;
};

/**
 * Fire-and-forget skill classification for a freshly created or content-edited
 * quest. Patches `mainQuests[questId].skills` directly via `set` (bypassing
 * `updateQuest` so internal trigger-key recursion doesn't fire). Used by
 * `addQuest`, `updateQuest` (on title/DoD/season change), and
 * `convertTaskToQuest`.
 *
 * Spec: docs/superpowers/specs/2026-05-10-skills-foundation.md §6.
 */
function triggerSkillClassification(
    get: () => GameStore,
    set: (
        partial: Partial<GameStore> | ((state: GameStore) => Partial<GameStore>),
    ) => void,
    questId: string,
): void {
    const quest = get().entities.quests.find((q) => q.id === questId);
    if (!quest) return;
    const linkedSeason = quest.seasonId
        ? get().entities.seasons.find((s) => s.id === quest.seasonId)
        : undefined;
    classifyQuestSkills({
        title: quest.title,
        definitionOfDone: quest.definitionOfDone || '',
        seasonValues: linkedSeason?.values || [],
        existingSkills: get().profile.skills.registry.map((s) => s.name),
        capRemaining: Math.max(0, SKILL_REGISTRY_CAP - get().profile.skills.registry.length),
    }).then((result) => {
        if (result.skills.length > 0) {
            set((state) => ({
                entities: {
                    ...state.entities,
                    quests: state.entities.quests.map((q) =>
                        q.id === questId ? { ...q, skills: result.skills } : q,
                    ),
                },
            }));
        }
        if (result.mergeProposal) {
            console.info('[quest-classifier] mergeProposal:', result.mergeProposal);
        }
    });
}

export const createQuestSlice: SliceCreator = (set, get) => ({
    addQuest: (questData: Omit<MainQuest, 'id' | 'createdAt'>) => {
        if (!isQuestDurationWithinLimit(questData.startDate, questData.unlockTime, questData.deadline)) {
            console.warn(
                `[addQuest] warning: sprint duration exceeds recommended ${MAX_QUEST_DURATION_DAYS} days`,
                { title: questData.title, startDate: questData.startDate, unlockTime: questData.unlockTime, deadline: questData.deadline }
            );
        }

        const id = generateId('mq');
        const newQuest: MainQuest = {
            ...questData,
            id,
            createdAt: new Date().toISOString(),
        };

        set((state) => ({
            entities: { ...state.entities, quests: [...state.entities.quests, newQuest] },
        }));

        emitEntityEvent('user', { type: 'quest', id, name: newQuest.title }, 'created');

        get().createEvent({
            type: 'quest.created',
            entity: { type: 'quest', id, name: newQuest.title },
        });
        usePlannerStore.getState().addEvent(
            'quest.created',
            { type: 'quest', id, name: newQuest.title },
            {
                linkedSeasonId: newQuest.seasonId,
                important: newQuest.important,
                deadline: newQuest.deadline,
            },
            { source: 'user', importance: 'medium' }
        );

        // Auto-generate tasks from Definition of Done
        if (questData.definitionOfDone) {
            const dodItems = parseDefinitionOfDone(questData.definitionOfDone);
            console.log(`[addQuest] Parsed ${dodItems.length} DoD items from quest "${newQuest.title}":`, dodItems);

            dodItems.forEach((item, index) => {
                get().addTask({
                    name: item,
                    description: `从副本「${newQuest.title}」的 Definition of Done 自动生成`,
                    important: questData.important ?? false,
                    effort: 'quick',
                    taskType: 'creative',
                    linkType: 'mainQuest',
                    linkedMainQuestId: id,
                    deadline: questData.deadline,
                });
                console.log(`[addQuest] Created task ${index + 1}: "${item}"`);
            });

            // Update quest progress tracking
            if (dodItems.length > 0) {
                get().updateQuest(id, {
                    progressTracking: {
                        mode: 'auto',
                        linkedTasksCount: dodItems.length,
                        completedTasksCount: 0,
                        autoProgress: 0,
                        manualProgress: 0,
                    },
                });
            }
        }

        // Fire-and-forget skill classification (2026-05-10).
        // See docs/superpowers/specs/2026-05-10-skills-foundation.md §6.
        triggerSkillClassification(get, set, id);

        return id;
    },

    updateQuest: (id: string, updates: Partial<MainQuest>) => {
        const quest = get().entities.quests.find((q) => q.id === id);
        if (!quest) return;

        // Auto-update status based on unlockTime
        const finalUpdates = { ...updates };
        if (updates.unlockTime !== undefined) {
            const unlockTimeValue = updates.unlockTime?.trim();
            if (unlockTimeValue && unlockTimeValue.match(/^\d{4}-\d{2}-\d{2}$/)) {
                const [year, month, day] = unlockTimeValue.split('-').map(Number);
                const unlockDate = new Date(year, month - 1, day);
                unlockDate.setHours(0, 0, 0, 0);

                const today = new Date();
                today.setHours(0, 0, 0, 0);

                if (unlockDate > today) {
                    finalUpdates.status = 'locked';
                } else if (quest?.status === 'locked') {
                    finalUpdates.status = 'active';
                }
            } else if (!unlockTimeValue && quest?.status === 'locked') {
                finalUpdates.status = 'active';
            }
        }

        if (!isQuestDurationWithinLimit(
            finalUpdates.startDate ?? quest.startDate,
            finalUpdates.unlockTime ?? quest.unlockTime,
            finalUpdates.deadline ?? quest.deadline
        )) {
            console.warn(
                `[updateQuest] warning: sprint duration exceeds recommended ${MAX_QUEST_DURATION_DAYS} days`,
                {
                    id,
                    title: quest.title,
                    startDate: finalUpdates.startDate ?? quest.startDate,
                    unlockTime: finalUpdates.unlockTime ?? quest.unlockTime,
                    deadline: finalUpdates.deadline ?? quest.deadline,
                }
            );
        }

        set((state) => ({
            entities: {
                ...state.entities,
                quests: state.entities.quests.map((q) =>
                    q.id === id ? { ...q, ...finalUpdates } : q
                ),
            },
        }));

        // Telemetry: emit updated (only when a tracked field actually changed)
        const diff = computeDiff(quest as unknown as Record<string, unknown>, finalUpdates as unknown as Record<string, unknown>, QUEST_TRACKED as unknown as readonly string[]);
        if (diff) emitEntityEvent('user', { type: 'quest', id, name: quest.title }, 'updated', { diff });

        // Re-classify skills when content fields change (2026-05-10).
        // See docs/superpowers/specs/2026-05-10-skills-foundation.md §6.
        // `progressTracking`/`skills`/etc. are intentionally NOT in the trigger
        // set, so internal updates (DoD task autogen, classifier patch) don't recurse.
        // Compare against the pre-update `quest` snapshot (captured at line 149)
        // so form-save flows that resubmit identical values don't burn classifier calls.
        const triggeringKeys: Array<keyof MainQuest> = ['title', 'definitionOfDone', 'seasonId'];
        const triggered = triggeringKeys.some(
            (k) => k in updates && updates[k] !== quest[k],
        );
        if (triggered) {
            triggerSkillClassification(get, set, id);
        }

        // If quest is being completed, unlock reward title and sync reward stickers once.
        const isTransitionToCompleted = finalUpdates.status === 'completed' && quest.status !== 'completed';
        if (isTransitionToCompleted && quest) {
            emitEntityEvent('user', { type: 'quest', id, name: quest.title }, 'completed');

            get().fireQuestCompletionEffects(id);

            usePlannerStore.getState().addEvent(
                'quest.completed',
                { type: 'quest', id: quest.id, name: quest.title },
                {
                    linkedSeasonId: quest.seasonId,
                    rewardXP: quest.rewardXP,
                    progress: quest.progress,
                },
                { source: 'user', importance: 'high' }
            );
        }

        // Bridge: quest.progress_updated (manual progress changes)
        if (finalUpdates.progress !== undefined && finalUpdates.progress !== quest.progress) {
            usePlannerStore.getState().addEvent(
                'quest.progress_updated',
                { type: 'quest', id: quest.id, name: quest.title },
                {
                    oldProgress: quest.progress,
                    newProgress: finalUpdates.progress,
                    linkedSeasonId: quest.seasonId,
                },
                { source: 'user', importance: 'low' }
            );
        }

        // Auto-refresh task importance calculations if quest importance changed
        if (finalUpdates.important !== undefined && quest && finalUpdates.important !== quest.important) {
            get().refreshTaskImportance();
        }

        // Sync DoD tasks when definitionOfDone is updated.
        // Bidirectional sync (2026-05-10): the DoD is a textual mirror of ALL
        // linked active task names, not just auto-generated ones. Removing a
        // line from DoD deletes the matching linked task regardless of origin.
        if (updates.definitionOfDone !== undefined && quest) {
            const newDod = updates.definitionOfDone || '';
            const normalizeDodName = (name: string) => name.trim();

            console.log('[updateQuest] DoD sync triggered...');

            const newItems = parseDefinitionOfDone(newDod);

            const linkedActiveTasks = get().entities.tasks.filter(
                (t) => t.linkedMainQuestId === id
            );
            const linkedArchivedTasks = get().archive.tasks.filter(
                (t) => t.linkedMainQuestId === id
            );
            // The DoD mirror tracks ACTIVE linked tasks only. We still track
            // archived tasks separately so we can unarchive (rather than
            // duplicate) when a DoD line matches an archived task name.
            const activeTaskNames = new Set(
                linkedActiveTasks.map((t) => normalizeDodName(t.name))
            );
            const archivedByName = new Map(
                linkedArchivedTasks.map((t) => [normalizeDodName(t.name), t]),
            );

            const normalizedNewItemSet = new Set(newItems.map((item) => normalizeDodName(item)));
            const itemsToAddOrRestore = newItems.filter(
                (item) => !activeTaskNames.has(normalizeDodName(item)),
            );
            const tasksToRemove = linkedActiveTasks.filter(
                (t) => !normalizedNewItemSet.has(normalizeDodName(t.name)),
            );

            // Add or restore tasks. If a DoD line matches an archived task
            // name, unarchive it (preserves history). Otherwise, create new.
            itemsToAddOrRestore.forEach((item) => {
                const archived = archivedByName.get(normalizeDodName(item));
                if (archived) {
                    get().unarchiveTask(archived.id);
                } else {
                    get().addTask({
                        name: item,
                        description: `从副本「${quest.title}」的 Definition of Done 自动生成`,
                        important: updates.important ?? quest.important ?? false,
                        effort: 'quick',
                        taskType: 'creative',
                        linkType: 'mainQuest',
                        linkedMainQuestId: id,
                        deadline: updates.deadline || quest.deadline,
                    });
                }
            });

            // Remove tasks no longer in DoD. Log destructive removals so a
            // mistaken edit leaves a breadcrumb in the dev console.
            tasksToRemove.forEach((task) => {
                if (task.pomodoroCount || task.completedAt || task.review || task.actualCosts?.time) {
                    console.warn(
                        `[updateQuest] DoD sync deleted task with history: "${task.name}"`,
                        {
                            pomodoroCount: task.pomodoroCount,
                            completedAt: task.completedAt,
                            review: task.review,
                            actualTimeMin: task.actualCosts?.time,
                        },
                    );
                }
                get().deleteTask(task.id);
            });

            // Recalculate quest progress
            if (itemsToAddOrRestore.length > 0 || tasksToRemove.length > 0) {
                get().recalculateQuestProgress(id);
            }
        }
    },

    // Fires title unlock + reward sticker + XP + orchestration for a completed quest.
    // Called from updateQuest on active→completed transition, and from the bridge
    // patch listener when a CLI/MCP completion arrives without going through updateQuest.
    fireQuestCompletionEffects: (questId: string) => {
        const quest = get().entities.quests.find((q) => q.id === questId);
        if (!quest) return;

        const completedAt = new Date().toISOString();
        const rewardText = quest.reward?.trim();
        const parsedRewards = rewardText ? parseRewardTexts(rewardText) : [];
        if (parsedRewards.length === 0) return;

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
                sourceId: quest.id,
                sourceTaskName: quest.title,
                sourceType: 'quest',
                status: 'available',
                createdAt: completedAt,
                x: placement.x,
                y: placement.y,
                rotation: placement.rotation,
                zIndex: placement.zIndex,
            };
        });
        set((state) => ({
            rewards: { ...state.rewards, pool: [...rewardStickers, ...(state.rewards.pool || [])] },
        }));
        for (const sticker of rewardStickers) {
            emitEntityEvent(
                'user',
                { type: 'reward', id: sticker.id, name: sticker.rawText },
                'created',
                { provenance: { source: 'quest', entityId: quest.id, aiSuggested: false } },
            );
        }
    },

    deleteQuest: (id: string) => {
        const questSnapshot = get().entities.quests.find((q) => q.id === id);

        set((state) => ({
            entities: {
                ...state.entities,
                quests: state.entities.quests.filter((q) => q.id !== id),
                tasks: state.entities.tasks.filter((t) => t.linkedMainQuestId !== id),
            },
            archive: {
                ...state.archive,
                quests: state.archive.quests.filter((q) => q.id !== id),
                tasks: state.archive.tasks.filter((t) => t.linkedMainQuestId !== id),
            },
        }));

        if (questSnapshot) {
            emitEntityEvent('user', { type: 'quest', id, name: questSnapshot.title }, 'deleted', { snapshot: questSnapshot });
        }
    },

    archiveQuest: (id: string) => {
        const quest = get().entities.quests.find((q) => q.id === id);
        if (!quest) return;

        set((state) => ({
            entities: { ...state.entities, quests: state.entities.quests.filter((q) => q.id !== id) },
            archive: {
                ...state.archive,
                quests: [
                    ...state.archive.quests,
                    { ...quest, status: 'archived' as const, archivedAt: new Date().toISOString() },
                ],
            },
        }));

        emitEntityEvent('user', { type: 'quest', id, name: quest.title }, 'archived');
    },

    unarchiveQuest: (id: string) => {
        const quest = get().archive.quests.find((q) => q.id === id);
        if (!quest) return;

        set((state) => ({
            archive: { ...state.archive, quests: state.archive.quests.filter((q) => q.id !== id) },
            entities: { ...state.entities, quests: [...state.entities.quests, { ...quest, status: 'active' as const }] },
        }));

        emitEntityEvent('user', { type: 'quest', id, name: quest.title }, 'unarchived');
    },

    updateArchivedQuest: (id: string, updates: Partial<MainQuest>) => {
        set((state) => ({
            archive: {
                ...state.archive,
                quests: state.archive.quests.map((quest) =>
                    quest.id === id ? { ...quest, ...updates } : quest
                ),
            },
        }));
    },

    convertTaskToQuest: (taskId: string) => {
        const task = get().entities.tasks.find((t) => t.id === taskId);
        if (!task) return null;

        const checklistItems = (task.checklist || [])
            .map((item) => ({
                text: item.text.trim(),
                completed: item.completed,
            }))
            .filter((item) => item.text.length > 0);

        const definitionOfDone = checklistItems.length > 0
            ? checklistItems.map((item) => `- ${item.text}`).join('\n')
            : undefined;

        // Create new quest from task
        const questId = generateId('mq');
        const newQuest: MainQuest = {
            id: questId,
            title: task.name,
            description: task.description,
            context: task.context?.trim() || undefined,
            definitionOfDone,
            createdAt: new Date().toISOString(),
            progressType: 'percentage',
            progress: 0,
            status: 'active',
            important: task.important,
            deadline: task.deadline,
            seasonId: task.seasonId || task.linkedSeasonId,
            progressTracking: {
                mode: 'auto',
                linkedTasksCount: 0,
                completedTasksCount: 0,
                autoProgress: 0,
                manualProgress: 0,
            },
        };

        // Delete the original task
        set((state) => ({
            entities: {
                ...state.entities,
                tasks: state.entities.tasks.filter((t) => t.id !== taskId),
                quests: [...state.entities.quests, newQuest],
            },
        }));

        // Promote DoD checklist items into quest-linked tasks
        checklistItems.forEach((item) => {
            const newTaskId = get().addTask({
                name: item.text,
                description: `Definition of Done auto-generated from quest "${newQuest.title}"`,
                context: task.context?.trim() || undefined,
                important: task.important,
                effort: 'quick',
                taskType: 'creative',
                linkType: 'mainQuest',
                linkedMainQuestId: questId,
                deadline: task.deadline,
            });

            if (item.completed) {
                get().updateTask(newTaskId, { status: 'completed' });
            }
        });

        if (checklistItems.length > 0) {
            get().recalculateQuestProgress(questId);
        }

        // Create event
        get().createEvent({
            type: 'task.promoted',
            entity: { type: 'task', id: taskId, name: task.name },
            details: { newQuestId: questId },
        });

        // Fire-and-forget skill classification (2026-05-10).
        // See docs/superpowers/specs/2026-05-10-skills-foundation.md §6.
        triggerSkillClassification(get, set, questId);

        return questId;
    },
});
