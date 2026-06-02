import type { CustomTask } from '../types/task';

export type Quadrant = 1 | 2 | 3 | 4;

/**
 * Derives an Eisenhower quadrant from a task's importance + deadline.
 * - Q1: important + urgent  (do first)
 * - Q2: important + not urgent  (schedule)
 * - Q3: not important + urgent  (delegate)
 * - Q4: not important + not urgent  (eliminate)
 *
 * "Urgent" = deadline today or in the past, or within 2 days. Tasks with no
 * deadline are treated as not urgent.
 */
export function getTaskQuadrant(task: CustomTask): Quadrant {
  const important = !!task.important;
  const urgent = isUrgent(task.deadline);
  if (important && urgent) return 1;
  if (important) return 2;
  if (urgent) return 3;
  return 4;
}

export function isUrgent(deadline?: string): boolean {
  if (!deadline) return false;
  const [y, m, d] = deadline.split('-').map(Number);
  if (!y || !m || !d) return false;
  const dl = new Date(y, m - 1, d);
  dl.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((dl.getTime() - today.getTime()) / 86_400_000);
  return diffDays <= 2;
}
