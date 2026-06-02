/**
 * v22 migration: merge RecurringTask into Habit.
 *
 * The user's "recurring tasks" concept is folded into Habit as the weekly
 * variant. Schedules become check-ins (no more spawned CustomTasks).
 *
 * Per-task mapping (best effort — there's no per-day history to migrate,
 * so streaks/completionHistory start fresh on the new Habit):
 *   frequency 'daily'   → frequencyType 'daily', targetPerDay 1
 *   frequency 'weekly'  → frequencyType 'weekly', daysOfWeek preserved
 *   frequency 'monthly' → frequencyType 'weekly', daysOfWeek = [dayOfMonth % 7]
 *                         (default Saturday=6 if dayOfMonth is missing)
 *
 * Also strips dead fields from existing habits + tasks:
 *   habit.category, habit.estimatedDuration → mapped to habit.effort
 *   customTask.sourceRecurringTaskId, customTask.generatedForDate
 *
 * Pure function, no side effects. Tests in src/__tests__/migrations/v22.test.ts.
 */

type Effort = 'quick' | 'medium' | 'long';

interface RecurringTaskLike {
  id?: string;
  name?: string;
  description?: string;
  frequency?: 'daily' | 'weekly' | 'monthly';
  daysOfWeek?: number[];
  dayOfMonth?: number;
  reminderTime?: string;
  time?: string;
  enabled?: boolean;
  createdAt?: string;
  important?: boolean;
  effort?: Effort;
  taskType?: string;
  linkedMainQuestId?: string;
  linkedSeasonId?: string;
  startDate?: string;
  endDate?: string;
  lastReminderDate?: string;
}

interface QuestLike {
  id?: string;
  seasonId?: string;
}

interface HabitLike {
  category?: string;
  estimatedDuration?: number;
  effort?: Effort;
  [key: string]: unknown;
}

interface CustomTaskLike {
  sourceRecurringTaskId?: string;
  generatedForDate?: string;
  [key: string]: unknown;
}

function durationToEffort(minutes: number | undefined): Effort | undefined {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes)) return undefined;
  if (minutes <= 20) return 'quick';
  if (minutes <= 75) return 'medium';
  return 'long';
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function resolveSeasonId(
  rt: RecurringTaskLike,
  quests: QuestLike[] | undefined,
): string | undefined {
  if (rt.linkedSeasonId) return rt.linkedSeasonId;
  if (!rt.linkedMainQuestId || !Array.isArray(quests)) return undefined;
  const q = quests.find((x) => x?.id === rt.linkedMainQuestId);
  return q?.seasonId;
}

function pickDayFromMonthly(dayOfMonth: number | undefined): number {
  if (typeof dayOfMonth !== 'number' || dayOfMonth < 1) return 6; // Saturday default
  return dayOfMonth % 7; // 1→1 Mon, 7→0 Sun, 30→2 Tue, etc.
}

function recurringTaskToHabit(
  rt: RecurringTaskLike,
  quests: QuestLike[] | undefined,
): Record<string, unknown> {
  const id =
    typeof rt.id === 'string' && rt.id
      ? rt.id.startsWith('habit_') || rt.id.startsWith('rt_')
        ? rt.id.replace(/^rt_/, 'habit_')
        : `habit_${rt.id}`
      : `habit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const frequencyType: 'daily' | 'weekly' = rt.frequency === 'daily' ? 'daily' : 'weekly';
  const daysOfWeek =
    rt.frequency === 'weekly'
      ? Array.isArray(rt.daysOfWeek) && rt.daysOfWeek.length > 0
        ? rt.daysOfWeek
        : [6]
      : rt.frequency === 'monthly'
        ? [pickDayFromMonthly(rt.dayOfMonth)]
        : undefined;

  const createdAt =
    typeof rt.createdAt === 'string' ? rt.createdAt : new Date().toISOString();
  const challengeStartDate =
    typeof rt.createdAt === 'string' && rt.createdAt.length >= 10
      ? rt.createdAt.slice(0, 10)
      : todayIsoDate();

  return {
    id,
    name: rt.name ?? 'Untitled habit',
    description: rt.description,
    emoji: undefined,
    frequencyType,
    targetPerDay: frequencyType === 'daily' ? 1 : undefined,
    daysOfWeek,
    targetDaysPerWeek: undefined,
    effort: 'medium' as Effort,
    seasonId: resolveSeasonId(rt, quests),
    startDate: rt.startDate,
    endDate: rt.endDate,
    reminderTime: rt.reminderTime ?? rt.time,
    lastReminderDate: rt.lastReminderDate,
    active: rt.enabled !== false,
    createdAt,
    streak: 0,
    longestStreak: 0,
    totalCompletions: 0,
    completionHistory: {},
    challengeStartDate,
    challengeRound: 1,
    challengeTarget: 100,
    challengeWindow: 120,
    challengeCarryOver: 0,
    equipped: false,
  };
}

function stripHabitDeadFields(habit: HabitLike): HabitLike {
  const next: HabitLike = { ...habit };
  if ('category' in next) {
    delete next.category;
  }
  if (typeof next.estimatedDuration === 'number') {
    if (!next.effort) {
      next.effort = durationToEffort(next.estimatedDuration);
    }
    delete next.estimatedDuration;
  } else if ('estimatedDuration' in next) {
    delete next.estimatedDuration;
  }
  return next;
}

function stripCustomTaskRecurringFields(task: CustomTaskLike): CustomTaskLike {
  const next: CustomTaskLike = { ...task };
  if ('sourceRecurringTaskId' in next) delete next.sourceRecurringTaskId;
  if ('generatedForDate' in next) delete next.generatedForDate;
  return next;
}

export function migrateV21ToV22(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object') {
    return {};
  }
  const next: Record<string, unknown> = { ...(input as Record<string, unknown>) };

  const recurringTasks = Array.isArray(next.recurringTasks)
    ? (next.recurringTasks as RecurringTaskLike[])
    : [];
  const habits = Array.isArray(next.habits)
    ? (next.habits as HabitLike[])
    : [];
  const archivedHabits = Array.isArray(next.archivedHabits)
    ? (next.archivedHabits as HabitLike[])
    : [];
  const quests = Array.isArray(next.mainQuests)
    ? (next.mainQuests as QuestLike[])
    : [];

  // Convert each recurring task into a habit and append.
  const convertedHabits = recurringTasks.map((rt) => recurringTaskToHabit(rt, quests));
  next.habits = [...habits.map(stripHabitDeadFields), ...convertedHabits];
  next.archivedHabits = archivedHabits.map(stripHabitDeadFields);

  delete next.recurringTasks;
  if ('archivedRecurringTasks' in next) {
    delete next.archivedRecurringTasks;
  }

  if (Array.isArray(next.customTasks)) {
    next.customTasks = (next.customTasks as CustomTaskLike[]).map(
      stripCustomTaskRecurringFields,
    );
  }
  if (Array.isArray(next.archivedTasks)) {
    next.archivedTasks = (next.archivedTasks as CustomTaskLike[]).map(
      stripCustomTaskRecurringFields,
    );
  }

  return next;
}
