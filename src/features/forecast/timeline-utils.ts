/**
 * Pure helpers for the Forecast Timeline Map.
 *
 * No React, no styling — just date math, forecast-to-entity matching, and
 * derivations the UI components need.
 */

import type { Forecast } from '../../types/forecast';
import type { Habit, MainQuest, CustomTask, Season } from '../../types/task';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// --- Date utilities ---

export function toMidnightUTC(d: Date | string): Date {
  const out = new Date(d);
  out.setUTCHours(0, 0, 0, 0);
  return out;
}

/**
 * Linear position of `date` along an axis from `start` to `end`.
 * Returns 0 when date <= start, 1 when date >= end. Outside that range is clamped.
 */
export function positionByDate(date: Date | string, start: Date, end: Date): number {
  const d = toMidnightUTC(date);
  const s = toMidnightUTC(start);
  const e = toMidnightUTC(end);
  const span = e.getTime() - s.getTime();
  if (span <= 0) return 0;
  return Math.max(0, Math.min(1, (d.getTime() - s.getTime()) / span));
}

/**
 * Returns the [today, max-end-date] range across active seasons.
 * If no seasons have an endDate, falls back to today + 90 days.
 */
export function dateRangeFromSeasons(seasons: Season[], today = new Date()): { start: Date; end: Date } {
  const todayUTC = toMidnightUTC(today);
  const ends = seasons
    .map((s) => s.endDate)
    .filter((e): e is string => typeof e === 'string' && e.length > 0)
    .map((e) => toMidnightUTC(e));
  if (ends.length === 0) {
    const fallback = new Date(todayUTC);
    fallback.setUTCDate(fallback.getUTCDate() + 90);
    return { start: todayUTC, end: fallback };
  }
  const maxEnd = ends.reduce((acc, d) => (d > acc ? d : acc));
  // Ensure end is at least 14 days past today, even if all seasons end soon.
  const minEnd = new Date(todayUTC);
  minEnd.setUTCDate(minEnd.getUTCDate() + 14);
  return { start: todayUTC, end: maxEnd > minEnd ? maxEnd : minEnd };
}

// --- Forecast matching ---

/**
 * Find the forecast best matching a quest's deadline question.
 *
 * Prefers forecasts that:
 *  1. Have a linkedEntity with kind='quest' and matching id.
 *  2. Have type='quest' and a question phrased around completion/done-by.
 *  3. Otherwise, the first matched forecast wins.
 *
 * Returns null if no forecast references this quest.
 */
export function matchForecastForQuest(quest: MainQuest, forecasts: Forecast[]): Forecast | null {
  const linked = forecasts.filter((f) =>
    (f.linkedEntities ?? []).some((e) => e.kind === 'quest' && e.id === quest.id),
  );
  if (linked.length === 0) return null;

  const completionPhrasing = /completed?\b|complete by|done by|finish(ed)?\b/i;
  const preferred = linked.find(
    (f) => f.type === 'quest' && completionPhrasing.test(f.question),
  );
  return preferred ?? linked[0];
}

/**
 * Find the equipment forecast for a habit, if any.
 *
 * "Equipment" = the agent's "Will [habit] reach equipped status by [date]?"
 * forecast. Identified by phrasing.
 */
export function matchEquipmentForecastForHabit(
  habit: Habit,
  forecasts: Forecast[],
): Forecast | null {
  const equipPhrasing = /equip(ped|ment)?\b|consecutive days|reach\s+'equipped'/i;
  const candidates = forecasts.filter(
    (f) =>
      (f.linkedEntities ?? []).some((e) => e.kind === 'habit' && e.id === habit.id) &&
      equipPhrasing.test(f.question),
  );
  return candidates[0] ?? null;
}

// --- Probability → color band ---

export type ProbabilityTone = 'high' | 'mid' | 'low' | 'neutral';

export function colorForProbability(p: number | null | undefined): ProbabilityTone {
  if (p == null) return 'neutral';
  if (p >= 0.6) return 'high';
  if (p >= 0.3) return 'mid';
  return 'low';
}

// --- Derivations ---

/**
 * Number of quests linked to a season that have NO deadline.
 * These can't be plotted on the timeline; we surface a count.
 */
export function deadlinelessQuestCount(season: Season, quests: MainQuest[]): number {
  return quests.filter(
    (q) => q.seasonId === season.id && q.status === 'active' && !q.deadline,
  ).length;
}

/**
 * Quests linked to a season that have a deadline AND are still active.
 * Sorted ascending by deadline (earliest first).
 */
export function plottableQuestsForSeason(season: Season, quests: MainQuest[]): MainQuest[] {
  return quests
    .filter((q) => q.seasonId === season.id && q.status === 'active' && q.deadline)
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!));
}

/**
 * Habits linked to a season for which an equipment forecast exists.
 * Sorted by the forecast horizon date ascending.
 */
export function plottableHabitsForSeason(
  season: Season,
  habits: Habit[],
  forecasts: Forecast[],
): Array<{ habit: Habit; forecast: Forecast }> {
  const out: Array<{ habit: Habit; forecast: Forecast }> = [];
  for (const habit of habits) {
    if (habit.seasonId !== season.id) continue;
    const forecast = matchEquipmentForecastForHabit(habit, forecasts);
    if (forecast) out.push({ habit, forecast });
  }
  return out.sort((a, b) => a.forecast.horizon.until.localeCompare(b.forecast.horizon.until));
}

// --- Habit forecast classification (for non-equipment kinds on the map) ---

export type HabitForecastKind = 'equipment' | 'rate' | 'abandonment';

/**
 * Classify a habit-typed forecast by question phrasing.
 *
 *   equipment   → "reach equipped status", "consecutive days", "≥21 of 30"
 *   abandonment → "0 check-ins", "no check-in", "go ≥N days without"
 *   rate        → everything else (accumulate ≥N, ≥X% completion rate, …)
 */
export function classifyHabitForecast(question: string): HabitForecastKind {
  if (/equip(ped|ment)?\b|consecutive days|reach\s+'?equipped'?/i.test(question)) {
    return 'equipment';
  }
  if (/0 check-ins|no check-in|without (a )?check-in|go\s+≥?\s*\d+\s+days\s+with/i.test(question)) {
    return 'abandonment';
  }
  return 'rate';
}

/**
 * All habit forecasts for habits in this season, classified by kind.
 * One row entry per (habit, forecast) pair — a habit may appear multiple
 * times if it has equipment + rate + abandonment forecasts. Sorted by
 * horizon ascending.
 */
export function plottableHabitForecastsForSeason(
  season: Season,
  habits: Habit[],
  forecasts: Forecast[],
): Array<{ habit: Habit; forecast: Forecast; kind: HabitForecastKind }> {
  const habitById = new Map(habits.map((h) => [h.id, h]));
  const out: Array<{ habit: Habit; forecast: Forecast; kind: HabitForecastKind }> = [];
  for (const f of forecasts) {
    if (f.type !== 'habit') continue;
    const link = (f.linkedEntities ?? []).find((e) => e.kind === 'habit');
    if (!link) continue;
    const habit = habitById.get(link.id);
    if (!habit) continue;
    if (habit.seasonId !== season.id) continue;
    out.push({ habit, forecast: f, kind: classifyHabitForecast(f.question) });
  }
  return out.sort((a, b) => a.forecast.horizon.until.localeCompare(b.forecast.horizon.until));
}

// --- Cross-cutting forecasts (not tied to any specific quest/habit) ---

export type CrossCuttingKind = 'velocity' | 'category' | 'engagement';

/**
 * Classify a forecast as cross-cutting if it has no linked quest or habit
 * (i.e. it can't be plotted on a season row keyed to a specific entity).
 * Returns null if the forecast does link to a quest/habit, or if its
 * phrasing doesn't match any cross-cutting kind.
 */
export function classifyCrossCuttingForecast(f: Forecast): CrossCuttingKind | null {
  const linked = f.linkedEntities ?? [];
  if (linked.some((e) => e.kind === 'quest' || e.kind === 'habit')) return null;
  const q = f.question;
  if (/weekly review|create\b.*\bquest|update\b.*\bquest|log a\b|engagement\b/i.test(q)) {
    return 'engagement';
  }
  if (/categor(y|ies)|each area|all four areas|career-area|health-area|connect-area|explore-area/i.test(q)) {
    return 'category';
  }
  if (/across all|≥\s*\d+\s+tasks?\b|throughput|velocit/i.test(q)) {
    return 'velocity';
  }
  return null;
}

/**
 * Forecasts to plot on the cross-cutting row. Returns one entry per
 * matching forecast, sorted by horizon ascending.
 */
export function plottableCrossCuttingForecasts(
  forecasts: Forecast[],
): Array<{ forecast: Forecast; kind: CrossCuttingKind }> {
  const out: Array<{ forecast: Forecast; kind: CrossCuttingKind }> = [];
  for (const f of forecasts) {
    const kind = classifyCrossCuttingForecast(f);
    if (kind) out.push({ forecast: f, kind });
  }
  return out.sort((a, b) => a.forecast.horizon.until.localeCompare(b.forecast.horizon.until));
}

// --- Overdue ---

export interface OverdueQuestItem {
  kind: 'quest';
  item: MainQuest;
  missedDays: number;
}

export interface OverdueTaskItem {
  kind: 'task';
  item: CustomTask;
  missedDays: number;
}

export type OverdueItem = OverdueQuestItem | OverdueTaskItem;

/**
 * Quests + tasks that are still active (status !== 'completed') and have a
 * deadline strictly before today. Sorted by missedDays descending.
 */
export function getOverdueItems(
  quests: MainQuest[],
  tasks: CustomTask[],
  today: Date = new Date(),
): OverdueItem[] {
  const todayMs = toMidnightUTC(today).getTime();

  function missedDaysFor(deadline: string): number | null {
    const ms = toMidnightUTC(deadline).getTime();
    if (ms >= todayMs) return null;
    return Math.floor((todayMs - ms) / MS_PER_DAY);
  }

  const out: OverdueItem[] = [];
  for (const item of quests) {
    if (!item.deadline || item.status === 'completed') continue;
    const missedDays = missedDaysFor(item.deadline);
    if (missedDays != null) out.push({ kind: 'quest', item, missedDays });
  }
  for (const item of tasks) {
    if (!item.deadline || item.status === 'completed') continue;
    const missedDays = missedDaysFor(item.deadline);
    if (missedDays != null) out.push({ kind: 'task', item, missedDays });
  }
  return out.sort((a, b) => b.missedDays - a.missedDays);
}
