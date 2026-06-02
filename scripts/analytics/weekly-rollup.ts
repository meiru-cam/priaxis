// scripts/analytics/weekly-rollup.ts

import type { DailySummary, WeeklyRollup, WeeklyTrends } from './types.ts';

/**
 * Computes a WeeklyRollup from an array of DailySummary objects.
 */
export function computeWeeklyRollup(
  summaries: DailySummary[],
  weekStart: string,
  weekEnd: string,
): WeeklyRollup {
  const trends = computeTrends(summaries);
  return { weekStart, weekEnd, dailySummaries: summaries, trends };
}

function computeTrends(summaries: DailySummary[]): WeeklyTrends {
  if (summaries.length === 0) {
    return {
      completionVelocity: 0,
      categoryBalance: {},
      streakHealth: 0,
      focusDistribution: {},
      estimationAccuracy: null,
    };
  }

  // Completion velocity: avg tasks/day
  const totalCompleted = summaries.reduce((s, d) => s + d.tasksCompleted, 0);
  const completionVelocity = totalCompleted / summaries.length;

  // Category balance: percentage of total completions
  const catTotals: Record<string, number> = {};
  for (const d of summaries) {
    for (const [cat, count] of Object.entries(d.categoryCounts)) {
      catTotals[cat] = (catTotals[cat] ?? 0) + count;
    }
  }
  const catSum = Object.values(catTotals).reduce((a, b) => a + b, 0);
  const categoryBalance: Record<string, number> = {};
  if (catSum > 0) {
    for (const [cat, count] of Object.entries(catTotals)) {
      categoryBalance[cat] = count / catSum;
    }
  }

  // Streak health: fraction of days with at least one completion
  const activeDays = summaries.filter((d) => d.tasksCompleted > 0).length;
  const streakHealth = activeDays / summaries.length;

  // Focus distribution: percentage of total quest progress per quest
  const questTotals: Record<string, number> = {};
  for (const d of summaries) {
    for (const qp of d.questProgress) {
      questTotals[qp.questId] = (questTotals[qp.questId] ?? 0) + qp.delta;
    }
  }
  const questSum = Object.values(questTotals).reduce((a, b) => a + b, 0);
  const focusDistribution: Record<string, number> = {};
  if (questSum > 0) {
    for (const [qid, delta] of Object.entries(questTotals)) {
      focusDistribution[qid] = delta / questSum;
    }
  }

  return {
    completionVelocity,
    categoryBalance,
    streakHealth,
    focusDistribution,
    estimationAccuracy: null,
  };
}
