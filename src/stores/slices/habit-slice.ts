/**
 * Habit Slice - Habit CRUD, check-in, reorder
 */

import type { Habit, HabitCompletionEntry } from '../../types/task';
import type { SliceCreator } from '../game-store-types';
import { createPrefixedId } from '../../lib/id';
import { toDateKey } from '../game-store-helpers';
import { evaluateDailyReward } from '../helpers/daily-reward-trigger';
import { EFFORT_MINUTES } from '../../constants/task';
import { emitEntityEvent } from '../../lib/telemetry/emit';
import { computeDiff } from '../../lib/telemetry/diff';

const HABIT_TRACKED = ['name', 'description', 'effort', 'startDate', 'endDate'] as const;

const generateId = (prefix: string) => createPrefixedId(prefix, 9);

// ====================== Streak helpers ======================

type CompletionHistory = Record<string, HabitCompletionEntry>;

function dateFromKey(key: string): Date {
    return new Date(`${key}T00:00:00Z`);
}

function shiftDayKey(key: string, deltaDays: number): string {
    const d = dateFromKey(key);
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return toDateKey(d);
}

// Week boundaries: Sunday=0 ... Saturday=6. A "week" is a Sun→Sat span keyed
// by its Sunday. countCheckinsInWeek includes only days whose count > 0.
function weekStartKey(key: string): string {
    const d = dateFromKey(key);
    const dow = d.getUTCDay();
    d.setUTCDate(d.getUTCDate() - dow);
    return toDateKey(d);
}

function countCheckinsInWeek(history: CompletionHistory, weekStart: string): number {
    let count = 0;
    for (let i = 0; i < 7; i++) {
        const dayKey = shiftDayKey(weekStart, i);
        if ((history[dayKey]?.count ?? 0) > 0) count++;
    }
    return count;
}

function weeklyTarget(habit: Pick<Habit, 'daysOfWeek' | 'targetDaysPerWeek'>): number {
    if (Array.isArray(habit.daysOfWeek) && habit.daysOfWeek.length > 0) {
        return habit.daysOfWeek.length;
    }
    if (typeof habit.targetDaysPerWeek === 'number' && habit.targetDaysPerWeek > 0) {
        return habit.targetDaysPerWeek;
    }
    return 1;
}

// Walks backward day-by-day from `today` while each day was checked in. Used
// for daily habits; mirrors the original logic in checkInHabit / backfillHabit.
function computeDailyStreak(history: CompletionHistory, today: string): number {
    let streak = 0;
    let cursor = today;
    while ((history[cursor]?.count ?? 0) > 0) {
        streak++;
        cursor = shiftDayKey(cursor, -1);
    }
    return streak;
}

// Walks backward week-by-week from the week containing `today`, counting
// consecutive weeks whose check-in count met or exceeded the target.
function computeWeeklyStreak(
    history: CompletionHistory,
    today: string,
    target: number,
): number {
    let streak = 0;
    let cursor = weekStartKey(today);
    while (true) {
        if (countCheckinsInWeek(history, cursor) >= target) {
            streak++;
            cursor = shiftDayKey(cursor, -7);
        } else {
            break;
        }
    }
    return streak;
}

function computeLongestStreak(
    history: CompletionHistory,
    frequencyType: Habit['frequencyType'],
    target: number,
): number {
    const days = Object.entries(history)
        .filter(([, e]) => (e?.count ?? 0) > 0)
        .map(([d]) => d)
        .sort();
    if (days.length === 0) return 0;

    if (frequencyType === 'daily') {
        let longest = 1;
        let current = 1;
        for (let i = 1; i < days.length; i++) {
            const prev = dateFromKey(days[i - 1]);
            const next = dateFromKey(days[i]);
            const diff = Math.round((next.getTime() - prev.getTime()) / (24 * 60 * 60 * 1000));
            if (diff === 1) {
                current++;
                longest = Math.max(longest, current);
            } else {
                current = 1;
            }
        }
        return longest;
    }

    // Weekly: scan weeks from the earliest check-in week forward; track the
    // longest run where each consecutive week met `target`.
    const firstWeek = weekStartKey(days[0]);
    const lastWeek = weekStartKey(days[days.length - 1]);
    let longest = 0;
    let current = 0;
    let cursor = firstWeek;
    while (cursor <= lastWeek) {
        if (countCheckinsInWeek(history, cursor) >= target) {
            current++;
            longest = Math.max(longest, current);
        } else {
            current = 0;
        }
        cursor = shiftDayKey(cursor, 7);
    }
    return longest;
}

/**
 * Canonical totalCompletions formula: distinct completed days (count > 0).
 * This matches backfillHabit's normalization — NOT the per-check-in increment
 * used by checkInHabit. For targetPerDay>1 habits this can differ from the
 * stale cache by design. Used by deriveHabitStats for parity.
 */
export function computeTotalCompletions(history: CompletionHistory): number {
    return Object.values(history).filter((e) => (e?.count ?? 0) > 0).length;
}

export function computeStreaksForHabit(
    habit: Pick<Habit, 'frequencyType' | 'daysOfWeek' | 'targetDaysPerWeek'>,
    history: CompletionHistory,
    today: string,
): { streak: number; longestStreak: number } {
    if (habit.frequencyType === 'weekly') {
        const target = weeklyTarget(habit);
        return {
            streak: computeWeeklyStreak(history, today, target),
            longestStreak: computeLongestStreak(history, 'weekly', target),
        };
    }
    return {
        streak: computeDailyStreak(history, today),
        longestStreak: computeLongestStreak(history, 'daily', 1),
    };
}

export function getChallengeProgress(habit: Habit): { current: number; daysElapsed: number; remaining: number } {
    const startDate = habit.challengeStartDate;
    if (!startDate) return { current: 0, daysElapsed: 0, remaining: habit.challengeTarget || 100 };

    const start = new Date(startDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = habit.challengeTarget || 100;
    const carryOver = habit.challengeCarryOver || 0;

    let checkInDays = 0;
    for (const [dateStr, entry] of Object.entries(habit.completionHistory || {})) {
        const date = new Date(dateStr);
        if (date >= start && date <= today) {
            if (entry.count > 0) checkInDays++;
        }
    }

    const current = carryOver + checkInDays;
    const daysElapsed = Math.floor((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    const remaining = Math.max(0, target - current);

    return { current, daysElapsed, remaining };
}

export const createHabitSlice: SliceCreator = (set, get) => ({
    addHabit: (habitData: Omit<Habit, 'id' | 'createdAt' | 'streak' | 'longestStreak' | 'totalCompletions' | 'completionHistory'>) => {
        const id = generateId('habit');
        const newHabit: Habit = {
            ...habitData,
            id,
            createdAt: new Date().toISOString(),
            // streak / longestStreak / totalCompletions are no longer stored — they
            // are derived from completionHistory on read (deriveHabitStats).
            completionHistory: {},
            challengeStartDate: habitData.challengeStartDate || toDateKey(new Date()),
            challengeRound: habitData.challengeRound || 1,
            challengeTarget: habitData.challengeTarget || 100,
            challengeWindow: habitData.challengeWindow || 120,
            challengeCarryOver: habitData.challengeCarryOver || 0,
            equipped: habitData.equipped || false,
        };

        set((state) => ({
            recurring: { ...state.recurring, habits: [...state.recurring.habits, newHabit] },
        }));

        emitEntityEvent('user', { type: 'habit', id, name: newHabit.name }, 'created');

        return id;
    },

    updateHabit: (id: string, updates: Partial<Habit>) => {
        const prevHabit = get().recurring.habits.find((h) => h.id === id);

        set((state) => ({
            recurring: {
                ...state.recurring,
                habits: state.recurring.habits.map((habit) =>
                    habit.id === id ? { ...habit, ...updates } : habit
                ),
            },
        }));

        if (prevHabit) {
            const diff = computeDiff(
                prevHabit as unknown as Record<string, unknown>,
                updates as Record<string, unknown>,
                HABIT_TRACKED,
            );
            if (diff) {
                emitEntityEvent('user', { type: 'habit', id, name: prevHabit.name }, 'updated', { diff });
            }
        }
    },

    deleteHabit: (id: string) => {
        const habit = get().recurring.habits.find((h) => h.id === id);
        const habitName = habit?.name ?? '';

        set((state) => ({
            recurring: { ...state.recurring, habits: state.recurring.habits.filter((h) => h.id !== id) },
            archive: { ...state.archive, habits: state.archive.habits.filter((h) => h.id !== id) },
        }));

        if (habit) {
            emitEntityEvent('user', { type: 'habit', id, name: habitName }, 'deleted', { snapshot: habit });
        }
    },

    archiveHabit: (id: string) => {
        const habit = get().recurring.habits.find((h) => h.id === id);
        if (!habit) return;

        set((state) => ({
            recurring: { ...state.recurring, habits: state.recurring.habits.filter((h) => h.id !== id) },
            archive: {
                ...state.archive,
                habits: [
                    ...state.archive.habits,
                    { ...habit, active: false, archivedAt: new Date().toISOString() },
                ],
            },
        }));
    },

    unarchiveHabit: (id: string) => {
        const habit = get().archive.habits.find((h) => h.id === id);
        if (!habit) return;
        const { archivedAt, ...rest } = habit as Habit;
        set((state) => ({
            archive: { ...state.archive, habits: state.archive.habits.filter((h) => h.id !== id) },
            recurring: {
                ...state.recurring,
                habits: [
                    ...state.recurring.habits,
                    {
                        ...rest,
                        active: true,
                    },
                ],
            },
        }));
    },

    reorderHabits: (dragId: string, targetId: string, archived = false) => {
        if (!dragId || !targetId || dragId === targetId) return;
        set((state) => {
            const sourceList = archived ? [...state.archive.habits] : [...state.recurring.habits];
            const from = sourceList.findIndex((h) => h.id === dragId);
            const to = sourceList.findIndex((h) => h.id === targetId);
            if (from < 0 || to < 0) return state;
            const [moved] = sourceList.splice(from, 1);
            sourceList.splice(to, 0, moved);
            return archived
                ? { archive: { ...state.archive, habits: sourceList } }
                : { recurring: { ...state.recurring, habits: sourceList } };
        });
    },

    checkInHabit: (id: string) => {
        const habit = get().recurring.habits.find((h) => h.id === id);
        if (!habit) return;

        const today = toDateKey(new Date()); // Local YYYY-MM-DD
        const now = new Date().toISOString();
        const currentEntry = habit.completionHistory[today] || { count: 0, timestamps: [] };

        const nextHistory: CompletionHistory = {
            ...habit.completionHistory,
            [today]: {
                count: currentEntry.count + 1,
                timestamps: [...currentEntry.timestamps, now],
            },
        };

        set((state) => ({
            recurring: {
                ...state.recurring,
                habits: state.recurring.habits.map((h) =>
                    h.id === id
                        ? {
                            ...h,
                            completionHistory: nextHistory,
                        }
                        : h
                ),
            },
        }));

        // Canonical telemetry checkin event — separate from the ring task.completed below.
        emitEntityEvent('user', { type: 'habit', id, name: habit.name }, 'checkin');

        // Grant rewards sized by effort (replaces former estimatedDuration path).
        if (habit.effort) {
            const focusMinutes = EFFORT_MINUTES[habit.effort];
            const energyCost = Math.max(1, Math.ceil(focusMinutes * (10 / 60))); // ~10 energy per hour
            const xpGain = Math.max(1, Math.ceil(focusMinutes * (40 / 60))); // ~40 xp per hour

            get().createEvent({
                type: 'task.completed', // Treat as task completion for monitor engine & stats
                entity: { type: 'habit', id: habit.id, name: habit.name },
                details: {
                    energyCost,
                    xpGain,
                    trackedMinutes: focusMinutes,
                    source: 'habit_checkin'
                },
            });
        }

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

        // Check if challenge is won
        const updatedHabit = get().recurring.habits.find(h => h.id === id);
        if (updatedHabit && !updatedHabit.equipped) {
            const progress = getChallengeProgress(updatedHabit);
            if (progress.current >= (updatedHabit.challengeTarget || 100)) {
                set((state) => ({
                    recurring: {
                        ...state.recurring,
                        habits: state.recurring.habits.map(h =>
                            h.id === id ? { ...h, equipped: true } : h
                        ),
                    },
                }));
            }
        }
    },

    backfillHabit: (id: string, date: string, completed: boolean) => {
        const habit = get().recurring.habits.find((h) => h.id === id);
        if (!habit) return;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;

        const wasCompleted = (habit.completionHistory[date]?.count ?? 0) > 0;
        if (completed && wasCompleted) return;
        if (!completed && !wasCompleted) return;

        const nextHistory: CompletionHistory = { ...habit.completionHistory };
        if (completed) {
            nextHistory[date] = { count: 1, timestamps: [`${date}T22:00:00.000Z`] };
        } else {
            delete nextHistory[date];
        }

        set((state) => ({
            recurring: {
                ...state.recurring,
                habits: state.recurring.habits.map((h) =>
                    h.id === id
                        ? {
                              ...h,
                              completionHistory: nextHistory,
                          }
                        : h,
                ),
            },
        }));
    },

    resetChallengeRound: (id: string) => {
        set((state) => ({
            recurring: {
                ...state.recurring,
                habits: state.recurring.habits.map(h => {
                    if (h.id !== id) return h;
                    const progress = getChallengeProgress(h);
                    const carryOver = Math.floor(progress.current * 0.6);
                    const startKey = h.challengeStartDate || h.createdAt;
                    const [sy, sm, sd] = startKey.split('-').map(Number);
                    const oldStart = sy && sm && sd ? new Date(sy, sm - 1, sd) : new Date(startKey);
                    const window = h.challengeWindow || 120;
                    const newStart = new Date(oldStart);
                    newStart.setDate(newStart.getDate() + window + 1);
                    return {
                        ...h,
                        challengeRound: (h.challengeRound || 1) + 1,
                        challengeStartDate: toDateKey(newStart),
                        challengeCarryOver: carryOver,
                    };
                }),
            },
        }));
    },
});
