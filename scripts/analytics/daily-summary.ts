// scripts/analytics/daily-summary.ts

import type { DailySummary, QuestProgressDelta } from './types.ts';
import type { ScriptGameEvent } from '../shared/types.ts';

/**
 * Computes a DailySummary from a list of game events for a given date.
 * Events should already be filtered to the target date.
 */
export function computeDailySummary(events: ScriptGameEvent[], date: string): DailySummary {
  let tasksCompleted = 0;
  let tasksCreated = 0;
  let pomodoroMinutes = 0;
  const categoryCounts: Record<string, number> = {};
  const questDeltas: Map<string, number> = new Map();

  for (const event of events) {
    switch (event.type) {
      case 'task.completed': {
        tasksCompleted++;
        const cat = event.details.category as string | undefined;
        if (cat) {
          categoryCounts[cat] = (categoryCounts[cat] ?? 0) + 1;
        }
        break;
      }
      case 'task.created':
        tasksCreated++;
        break;
      case 'pomodoro.completed': {
        const mins = (event.details.durationMinutes as number) ?? 25;
        pomodoroMinutes += mins;
        break;
      }
      case 'quest.updated':
      case 'quest.completed': {
        const delta = (event.details.progressDelta as number) ?? 0;
        if (delta > 0 && event.entity.type === 'quest') {
          const prev = questDeltas.get(event.entity.id) ?? 0;
          questDeltas.set(event.entity.id, prev + delta);
        }
        break;
      }
    }
  }

  const questProgress: QuestProgressDelta[] = [...questDeltas.entries()].map(
    ([questId, delta]) => ({ questId, delta }),
  );

  return {
    date,
    tasksCompleted,
    tasksCreated,
    questProgress,
    categoryCounts,
    // TODO: Streak computation requires multi-day context — deferred to weekly rollup
    streaks: { current: 0, longest: 0 },
    pomodoroMinutes,
  };
}

/**
 * Filters events to a specific date (YYYY-MM-DD).
 */
export function filterEventsByDate(events: ScriptGameEvent[], date: string): ScriptGameEvent[] {
  return events.filter((e) => e.timestamp.startsWith(date));
}
