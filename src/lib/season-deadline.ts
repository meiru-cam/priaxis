export const URGENT_DEADLINE_DAYS = 21;

export type DeadlineState =
  | { kind: 'none' }
  | { kind: 'normal'; daysRemaining: number; endDate: string }
  | { kind: 'urgent'; daysRemaining: number; endDate: string }
  | { kind: 'overdue'; daysOverdue: number; endDate: string };

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Compare two dates as **calendar days in the user's local timezone**.
 *
 * `endDate` is a `'YYYY-MM-DD'` string (no timezone) and represents a local
 * calendar day; `today` is `new Date()` (local now). Reading UTC components
 * off a local-now `Date` shifts the day forward for users east of UTC after
 * ~16:00 local, producing off-by-one days near deadlines.
 */
export function getDeadlineState(endDate: string | undefined, today: Date = new Date()): DeadlineState {
  if (!endDate) return { kind: 'none' };
  const [y, m, d] = endDate.split('-').map(Number);
  if (!y || !m || !d) return { kind: 'none' };
  const dueLocal = Date.UTC(y, m - 1, d);
  const todayLocal = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const diffDays = Math.round((dueLocal - todayLocal) / MS_PER_DAY);

  if (diffDays < 0) return { kind: 'overdue', daysOverdue: -diffDays, endDate };
  if (diffDays <= URGENT_DEADLINE_DAYS) return { kind: 'urgent', daysRemaining: diffDays, endDate };
  return { kind: 'normal', daysRemaining: diffDays, endDate };
}
