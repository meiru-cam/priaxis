// src/lib/reflection-period.ts
import type { ReflectionPeriod } from '../types/reflection';

export interface DateRange { start: Date; end: Date; }

// ─── Format helpers ──────────────────────────────────────────────────────────

const pad2 = (n: number) => String(n).padStart(2, '0');

/** ISO week number, Monday-anchored, returns [year, week]. */
function isoWeek(d: Date): [number, number] {
  // Copy date, set to nearest Thursday (per ISO-8601)
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = (target.getUTCDay() + 6) % 7; // Mon=0..Sun=6
  target.setUTCDate(target.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const diff = (target.getTime() - firstThursday.getTime()) / 86400000;
  const week = 1 + Math.round((diff - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return [target.getUTCFullYear(), week];
}

/** Get the Monday of the ISO week containing `d`. UTC. */
function isoWeekStart(d: Date): Date {
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNum);
  return target;
}

/** Date of Jan 4 (always in ISO week 1) for `year`. UTC. */
function jan4(year: number): Date {
  return new Date(Date.UTC(year, 0, 4));
}

export function dateKeyFor(period: ReflectionPeriod, date: Date): string {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  switch (period) {
    case 'day':     return `${y}-${pad2(m)}-${pad2(d)}`;
    case 'month':   return `${y}-${pad2(m)}`;
    case 'quarter': return `${y}-Q${Math.floor((m - 1) / 3) + 1}`;
    case 'year':    return `${y}`;
    case 'week': {
      const [wy, ww] = isoWeek(date);
      return `${wy}-W${pad2(ww)}`;
    }
  }
}

const PATTERNS: Array<[RegExp, ReflectionPeriod]> = [
  [/^\d{4}-\d{2}-\d{2}$/, 'day'],
  [/^\d{4}-W\d{2}$/, 'week'],
  [/^\d{4}-\d{2}$/, 'month'],
  [/^\d{4}-Q[1-4]$/, 'quarter'],
  [/^\d{4}$/, 'year'],
];

export function parseDateKey(key: string): { period: ReflectionPeriod; range: DateRange } {
  for (const [pattern, period] of PATTERNS) {
    if (pattern.test(key)) return { period, range: rangeForPeriod(period, key) };
  }
  throw new Error(`Invalid reflection dateKey: ${key}`);
}

function rangeForPeriod(period: ReflectionPeriod, key: string): DateRange {
  if (period === 'day') {
    const [y, m, d] = key.split('-').map(Number);
    const start = new Date(Date.UTC(y, m - 1, d));
    return { start, end: start };
  }
  if (period === 'month') {
    const [y, m] = key.split('-').map(Number);
    const start = new Date(Date.UTC(y, m - 1, 1));
    const end = new Date(Date.UTC(y, m, 0)); // last day of month
    return { start, end };
  }
  if (period === 'quarter') {
    const [yStr, qStr] = key.split('-Q');
    const y = Number(yStr);
    const q = Number(qStr);
    const startMonth = (q - 1) * 3;
    return {
      start: new Date(Date.UTC(y, startMonth, 1)),
      end:   new Date(Date.UTC(y, startMonth + 3, 0)),
    };
  }
  if (period === 'year') {
    const y = Number(key);
    return {
      start: new Date(Date.UTC(y, 0, 1)),
      end:   new Date(Date.UTC(y, 11, 31)),
    };
  }
  // week
  const [yStr, wStr] = key.split('-W');
  const y = Number(yStr);
  const w = Number(wStr);
  // Start = Monday of week w in year y. Use Jan 4 trick.
  const jan4Date = jan4(y);
  const week1Monday = isoWeekStart(jan4Date);
  const start = new Date(week1Monday);
  start.setUTCDate(week1Monday.getUTCDate() + (w - 1) * 7);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return { start, end };
}

export const rangeForKey = (key: string): DateRange => parseDateKey(key).range;

export function prevDateKey(period: ReflectionPeriod, key: string): string {
  const { range: { start } } = parseDateKey(key);
  const d = new Date(start);
  switch (period) {
    case 'day':     d.setUTCDate(d.getUTCDate() - 1); break;
    case 'week':    d.setUTCDate(d.getUTCDate() - 7); break;
    case 'month':   d.setUTCMonth(d.getUTCMonth() - 1); break;
    case 'quarter': d.setUTCMonth(d.getUTCMonth() - 3); break;
    case 'year':    d.setUTCFullYear(d.getUTCFullYear() - 1); break;
  }
  return dateKeyFor(period, d);
}

export function nextDateKey(period: ReflectionPeriod, key: string): string {
  const { range: { end } } = parseDateKey(key);
  const d = new Date(end);
  d.setUTCDate(d.getUTCDate() + 1);
  return dateKeyFor(period, d);
}
