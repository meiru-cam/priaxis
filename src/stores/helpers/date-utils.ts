import type { DailyCompletionSnapshot } from '../../types/game-data';
import type { AppState } from '../../types/app-state';
import type { CustomTask } from '../../types/task';

export function getCurrentMonthStr(now: Date = new Date()): string {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function toDateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function parseLegacyDayString(dayStr?: string): Date | null {
    if (!dayStr) return null;
    const parsed = new Date(dayStr);
    if (Number.isNaN(parsed.getTime())) return null;
    parsed.setHours(0, 0, 0, 0);
    return parsed;
}

// v23b: taskLogs is dropped — derive daily counts directly from task timestamps.
// Hard-deleted tasks (not archived) are not counted; that loss is acceptable since
// dailyCompletionSnapshots has no displayed UI consumer and the data is best-effort.
export function computeDailySnapshotFromState(
    state: { entities: Pick<AppState['entities'], 'tasks'>; archive: Pick<AppState['archive'], 'tasks'> },
    dateKey: string,
): DailyCompletionSnapshot {
    const hasDatePrefix = (value: unknown, prefix: string) =>
        typeof value === 'string' && value.startsWith(prefix);

    const taskById = new Map<string, CustomTask>();
    [...state.entities.tasks, ...state.archive.tasks].forEach((task) => {
        if (!taskById.has(task.id)) {
            taskById.set(task.id, task);
        }
    });
    const allTasks = Array.from(taskById.values());
    const tasksCreated = allTasks.filter((task) => hasDatePrefix(task.createdAt, dateKey)).length;
    const tasksCompleted = allTasks.filter(
        (task) => hasDatePrefix(task.completedAt, dateKey)
    ).length;
    const completionRate = tasksCreated > 0 ? (tasksCompleted / tasksCreated) * 100 : 0;

    return {
        date: dateKey,
        tasksCreated,
        tasksCompleted,
        completionRate: Math.max(0, Math.min(100, completionRate)),
        frozenAt: new Date().toISOString(),
        source: 'fallback',
    };
}
