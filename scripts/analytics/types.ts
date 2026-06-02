// scripts/analytics/types.ts
//
// Types for the Event Analytics Engine. DailySummary captures per-day metrics
// from game events. WeeklyRollup aggregates summaries into trend data used by
// the Game Master and Personalization Layer.

export interface QuestProgressDelta {
  questId: string;
  delta: number;
}

export interface DailySummary {
  date: string;                                    // YYYY-MM-DD
  tasksCompleted: number;
  tasksCreated: number;
  questProgress: QuestProgressDelta[];
  categoryCounts: Record<string, number>;          // dynamic keys from event data
  streaks: { current: number; longest: number };
  pomodoroMinutes: number;
}

export interface WeeklyTrends {
  completionVelocity: number;                      // avg tasks/day
  categoryBalance: Record<string, number>;         // percentage per category (0-1)
  streakHealth: number;                            // 0-1
  focusDistribution: Record<string, number>;       // % attention per season
  /** Actual vs deadline accuracy — null until deadline tracking is implemented */
  estimationAccuracy: number | null;
}

export interface WeeklyRollup {
  weekStart: string;                               // YYYY-MM-DD (Monday)
  weekEnd: string;
  dailySummaries: DailySummary[];
  trends: WeeklyTrends;
}
