import type { CustomTask } from '../types/task';
import { toDateKey } from '../stores/helpers/date-utils';

export interface DailyThresholds {
  creative: number;
  maintenance: number;
  habits: number;
}

export const DEFAULT_DAILY_THRESHOLDS: DailyThresholds = {
  creative: 1,
  maintenance: 2,
  habits: 1,
};

export interface DailyThresholdInput {
  /** YYYY-MM-DD local date to evaluate */
  date: string;
  completedTasks: CustomTask[];
  habitCheckinsToday: number;
}

function isSameLocalDay(isoTimestamp: string | undefined, ymd: string): boolean {
  if (!isoTimestamp) return false;
  return toDateKey(new Date(isoTimestamp)) === ymd;
}

/**
 * "Productive day" rule: ALL criteria must be met (AND).
 * - creative tasks completed today >= thresholds.creative
 * - maintenance tasks completed today >= thresholds.maintenance
 * - habit check-ins today >= thresholds.habits
 *
 * A threshold of 0 means that criterion is not required.
 */
export function isMeaningfulDay(
  input: DailyThresholdInput,
  thresholds: DailyThresholds = DEFAULT_DAILY_THRESHOLDS,
): boolean {
  const todayTasks = input.completedTasks.filter((t) => isSameLocalDay(t.completedAt, input.date));

  const creativeDone = todayTasks.filter((t) => t.taskType === 'creative').length;
  const maintenanceDone = todayTasks.filter((t) => t.taskType === 'maintenance').length;

  return (
    creativeDone >= thresholds.creative &&
    maintenanceDone >= thresholds.maintenance &&
    input.habitCheckinsToday >= thresholds.habits
  );
}
