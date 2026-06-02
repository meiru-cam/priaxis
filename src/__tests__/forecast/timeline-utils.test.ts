import { describe, it, expect } from 'vitest';
import {
  positionByDate,
  dateRangeFromSeasons,
  matchForecastForQuest,
  matchEquipmentForecastForHabit,
  colorForProbability,
  deadlinelessQuestCount,
  plottableQuestsForSeason,
  plottableHabitsForSeason,
  plottableHabitForecastsForSeason,
  classifyHabitForecast,
  classifyCrossCuttingForecast,
  plottableCrossCuttingForecasts,
  getOverdueItems,
} from '../../features/forecast/timeline-utils';
import type { Forecast } from '../../types/forecast';
import type { Habit, MainQuest, CustomTask, Season } from '../../types/task';

const TODAY = new Date('2026-04-26T00:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function makeSeason(p: Partial<Season>): Season {
  return {
    id: 's1',
    name: 'Test Season',
    category: 'career',
    values: ['career'],
    startDate: '2026-04-01',
    endDate: '2026-10-31',
    status: 'active',
    createdAt: '2026-04-01T00:00:00Z',
    ...p,
  };
}

function makeQuest(p: Partial<MainQuest>): MainQuest {
  return {
    id: 'q1',
    title: 'Quest 1',
    createdAt: '2026-04-01T00:00:00Z',
    progressType: 'percentage',
    progress: 0,
    status: 'active',
    important: false,
    seasonId: 's1',
    ...p,
  } as MainQuest;
}

function makeTask(p: Partial<CustomTask>): CustomTask {
  return {
    id: 't1',
    name: 'Task 1',
    completed: false,
    status: 'todo',
    createdAt: '2026-04-01T00:00:00Z',
    linkType: 'mainQuest',
    important: false,
    effort: 'medium',
    taskType: 'tax',
    ...p,
  } as CustomTask;
}

function makeHabit(p: Partial<Habit & { seasonId?: string }>): Habit {
  return {
    id: 'h1',
    name: 'Sleep before 23:00',
    category: 'life',
    frequencyType: 'daily',
    targetPerDay: 1,
    streak: 0,
    longestStreak: 0,
    totalCompletions: 0,
    completionHistory: {},
    active: true,
    createdAt: '2026-04-01T00:00:00Z',
    seasonId: 's1',
    ...p,
  } as Habit;
}

function makeForecast(p: Partial<Forecast> & { question: string }): Forecast {
  return {
    id: 'f1',
    type: 'quest',
    linkedEntities: [],
    horizon: { until: '2026-06-30', days: 65 },
    probability: 0.5,
    ci90: [0.3, 0.7],
    rationale: '',
    evidence: [],
    swing: 0,
    generatedAt: '2026-04-26T00:00:00Z',
    ...p,
  };
}

describe('positionByDate', () => {
  it('returns 0 at start, 1 at end, mid for halfway', () => {
    const start = new Date('2026-04-26');
    const end = new Date('2026-10-26'); // ~6 months
    expect(positionByDate('2026-04-26', start, end)).toBeCloseTo(0, 2);
    expect(positionByDate('2026-10-26', start, end)).toBeCloseTo(1, 2);
    expect(positionByDate('2026-07-26', start, end)).toBeGreaterThan(0.45);
    expect(positionByDate('2026-07-26', start, end)).toBeLessThan(0.55);
  });

  it('clamps before-start to 0 and after-end to 1', () => {
    const start = new Date('2026-04-26');
    const end = new Date('2026-10-26');
    expect(positionByDate('2026-01-01', start, end)).toBe(0);
    expect(positionByDate('2027-01-01', start, end)).toBe(1);
  });
});

describe('dateRangeFromSeasons', () => {
  it('takes today as start and max(endDate) as end', () => {
    const seasons = [
      makeSeason({ id: 's1', endDate: '2026-09-30' }),
      makeSeason({ id: 's2', endDate: '2026-12-31' }),
      makeSeason({ id: 's3', endDate: '2026-07-15' }),
    ];
    const r = dateRangeFromSeasons(seasons, TODAY);
    expect(r.start.toISOString().slice(0, 10)).toBe('2026-04-26');
    expect(r.end.toISOString().slice(0, 10)).toBe('2026-12-31');
  });

  it('falls back to today + 90 days when no seasons have endDate', () => {
    const seasons = [makeSeason({ endDate: undefined })];
    const r = dateRangeFromSeasons(seasons, TODAY);
    const days = Math.round((r.end.getTime() - r.start.getTime()) / DAY);
    expect(days).toBe(90);
  });

  it('enforces a minimum 14-day window even when all seasons end immediately', () => {
    const seasons = [makeSeason({ endDate: '2026-04-27' })];
    const r = dateRangeFromSeasons(seasons, TODAY);
    const days = Math.round((r.end.getTime() - r.start.getTime()) / DAY);
    expect(days).toBeGreaterThanOrEqual(14);
  });
});

describe('matchForecastForQuest', () => {
  const quest = makeQuest({ id: 'q1' });

  it('returns null when no forecast references the quest', () => {
    expect(matchForecastForQuest(quest, [])).toBeNull();
    expect(
      matchForecastForQuest(quest, [
        makeForecast({ question: 'unrelated', linkedEntities: [{ kind: 'quest', id: 'qX', name: 'X' }] }),
      ]),
    ).toBeNull();
  });

  it('prefers a quest-typed completion-phrased forecast over a generic match', () => {
    const generic = makeForecast({
      id: 'a',
      type: 'conditional',
      question: 'If user does NOT start, will downstream stall?',
      linkedEntities: [{ kind: 'quest', id: 'q1', name: 'Quest 1' }],
    });
    const completion = makeForecast({
      id: 'b',
      type: 'quest',
      question: 'Will Quest 1 be completed by 2026-05-15?',
      linkedEntities: [{ kind: 'quest', id: 'q1', name: 'Quest 1' }],
    });
    expect(matchForecastForQuest(quest, [generic, completion])?.id).toBe('b');
  });

  it('falls back to the first match when no completion-phrased one exists', () => {
    const generic = makeForecast({
      id: 'a',
      type: 'conditional',
      question: 'unrelated framing',
      linkedEntities: [{ kind: 'quest', id: 'q1', name: 'Quest 1' }],
    });
    expect(matchForecastForQuest(quest, [generic])?.id).toBe('a');
  });
});

describe('matchEquipmentForecastForHabit', () => {
  const habit = makeHabit({ id: 'h1' });

  it('matches forecasts with equipment phrasing', () => {
    const eq = makeForecast({
      id: 'eq',
      type: 'habit',
      question: "Will 'Sleep before 23:00' reach equipped status (≥21 of 30 days) by 2026-06-30?",
      linkedEntities: [{ kind: 'habit', id: 'h1', name: 'Sleep before 23:00' }],
    });
    expect(matchEquipmentForecastForHabit(habit, [eq])?.id).toBe('eq');
  });

  it('does not match abandonment-risk or rate-change forecasts', () => {
    const aband = makeForecast({
      id: 'a',
      type: 'habit',
      question: "Will 'Sleep before 23:00' log 0 check-ins across the next 14 days?",
      linkedEntities: [{ kind: 'habit', id: 'h1', name: 'Sleep before 23:00' }],
    });
    expect(matchEquipmentForecastForHabit(habit, [aband])).toBeNull();
  });

  it('returns null when no habit forecast matches', () => {
    expect(matchEquipmentForecastForHabit(habit, [])).toBeNull();
  });
});

describe('colorForProbability', () => {
  it('maps to four bands', () => {
    expect(colorForProbability(0.8)).toBe('high');
    expect(colorForProbability(0.6)).toBe('high');
    expect(colorForProbability(0.45)).toBe('mid');
    expect(colorForProbability(0.3)).toBe('mid');
    expect(colorForProbability(0.1)).toBe('low');
    expect(colorForProbability(null)).toBe('neutral');
    expect(colorForProbability(undefined)).toBe('neutral');
  });
});

describe('deadlinelessQuestCount', () => {
  const season = makeSeason({ id: 's1' });

  it('counts active quests on this season with no deadline', () => {
    const quests = [
      makeQuest({ id: 'q1', seasonId: 's1', deadline: '2026-05-15' }),
      makeQuest({ id: 'q2', seasonId: 's1', deadline: undefined }),
      makeQuest({ id: 'q3', seasonId: 's1', deadline: undefined }),
      makeQuest({ id: 'q4', seasonId: 's2', deadline: undefined }),
      makeQuest({ id: 'q5', seasonId: 's1', deadline: undefined, status: 'completed' }),
    ];
    expect(deadlinelessQuestCount(season, quests)).toBe(2);
  });
});

describe('plottableQuestsForSeason', () => {
  const season = makeSeason({ id: 's1' });

  it('returns active quests with deadline, sorted by deadline asc', () => {
    const quests = [
      makeQuest({ id: 'q1', seasonId: 's1', deadline: '2026-06-30' }),
      makeQuest({ id: 'q2', seasonId: 's1', deadline: '2026-05-15' }),
      makeQuest({ id: 'q3', seasonId: 's1', deadline: undefined }),
      makeQuest({ id: 'q4', seasonId: 's2', deadline: '2026-05-01' }),
      makeQuest({ id: 'q5', seasonId: 's1', deadline: '2026-05-01', status: 'completed' }),
    ];
    const out = plottableQuestsForSeason(season, quests);
    expect(out.map((q) => q.id)).toEqual(['q2', 'q1']);
  });
});

describe('plottableHabitsForSeason', () => {
  const season = makeSeason({ id: 's1' });

  it('returns habits with equipment forecasts on this season, sorted by horizon', () => {
    const h1 = makeHabit({ id: 'h1', seasonId: 's1' });
    const h2 = makeHabit({ id: 'h2', seasonId: 's1', name: 'Wake before 7:00' });
    const h3 = makeHabit({ id: 'h3', seasonId: 's2', name: 'Other Habit' });
    const fe1 = makeForecast({
      id: 'fe1',
      type: 'habit',
      question: "Will Sleep reach equipped status by 2026-08-30?",
      horizon: { until: '2026-08-30', days: 126 },
      linkedEntities: [{ kind: 'habit', id: 'h1', name: h1.name }],
    });
    const fe2 = makeForecast({
      id: 'fe2',
      type: 'habit',
      question: "Will Wake reach equipped status (consecutive days) by 2026-06-15?",
      horizon: { until: '2026-06-15', days: 50 },
      linkedEntities: [{ kind: 'habit', id: 'h2', name: h2.name }],
    });
    const aband = makeForecast({
      id: 'a',
      type: 'habit',
      question: "Will Sleep log 0 check-ins?",
      linkedEntities: [{ kind: 'habit', id: 'h1', name: h1.name }],
    });
    const out = plottableHabitsForSeason(season, [h1, h2, h3], [fe1, fe2, aband]);
    expect(out.map((x) => x.habit.id)).toEqual(['h2', 'h1']); // h2 horizon earlier
    expect(out.find((x) => x.habit.id === 'h1')?.forecast.id).toBe('fe1'); // equipment, not aband
  });

  it('skips habits with no equipment forecast', () => {
    const h1 = makeHabit({ id: 'h1', seasonId: 's1' });
    const aband = makeForecast({
      id: 'a',
      type: 'habit',
      question: "Will h1 log 0 check-ins?",
      linkedEntities: [{ kind: 'habit', id: 'h1', name: h1.name }],
    });
    expect(plottableHabitsForSeason(makeSeason({ id: 's1' }), [h1], [aband])).toEqual([]);
  });
});

describe('classifyHabitForecast', () => {
  it('detects equipment phrasing', () => {
    expect(classifyHabitForecast("Will Sleep reach equipped status by 2026-06-30?")).toBe('equipment');
    expect(classifyHabitForecast('Will Wake achieve ≥21 consecutive days?')).toBe('equipment');
  });
  it('detects abandonment phrasing', () => {
    expect(classifyHabitForecast('Will Sleep log 0 check-ins across 14 days?')).toBe('abandonment');
    expect(classifyHabitForecast('Will user go ≥14 days with no check-in?')).toBe('abandonment');
  });
  it('falls back to rate for thresholds and percentages', () => {
    expect(classifyHabitForecast('Will Sleep accumulate ≥5 check-ins by 2026-05-29?')).toBe('rate');
    expect(classifyHabitForecast('Will Eat reach ≥40% daily completion rate?')).toBe('rate');
  });
});

describe('plottableHabitForecastsForSeason', () => {
  const season = makeSeason({ id: 's1' });

  it('returns equipment + rate + abandonment forecasts, sorted by horizon', () => {
    const h1 = makeHabit({ id: 'h1', seasonId: 's1' });
    const eq = makeForecast({
      id: 'eq',
      type: 'habit',
      question: "Will Sleep reach equipped status by 2026-08-30?",
      horizon: { until: '2026-08-30', days: 126 },
      linkedEntities: [{ kind: 'habit', id: 'h1', name: h1.name }],
    });
    const rate = makeForecast({
      id: 'rate',
      type: 'habit',
      question: "Will Sleep accumulate ≥5 check-ins by 2026-05-29?",
      horizon: { until: '2026-05-29', days: 33 },
      linkedEntities: [{ kind: 'habit', id: 'h1', name: h1.name }],
    });
    const aband = makeForecast({
      id: 'a',
      type: 'habit',
      question: "Will Sleep log 0 check-ins across the next 14 days?",
      horizon: { until: '2026-05-10', days: 14 },
      linkedEntities: [{ kind: 'habit', id: 'h1', name: h1.name }],
    });
    const out = plottableHabitForecastsForSeason(season, [h1], [eq, rate, aband]);
    expect(out.map((x) => `${x.forecast.id}:${x.kind}`)).toEqual([
      'a:abandonment',
      'rate:rate',
      'eq:equipment',
    ]);
  });

  it('skips forecasts whose habit is on a different season', () => {
    const h1 = makeHabit({ id: 'h1', seasonId: 's2' });
    const eq = makeForecast({
      id: 'eq',
      type: 'habit',
      question: 'equipped status',
      linkedEntities: [{ kind: 'habit', id: 'h1', name: h1.name }],
    });
    expect(plottableHabitForecastsForSeason(season, [h1], [eq])).toEqual([]);
  });

  it('ignores non-habit forecasts', () => {
    const h1 = makeHabit({ id: 'h1', seasonId: 's1' });
    const q = makeForecast({
      id: 'q',
      type: 'quest',
      question: 'unrelated',
      linkedEntities: [{ kind: 'habit', id: 'h1', name: h1.name }],
    });
    expect(plottableHabitForecastsForSeason(season, [h1], [q])).toEqual([]);
  });
});

describe('classifyCrossCuttingForecast', () => {
  it('returns null when forecast is linked to a quest or habit', () => {
    const linkedQuest = makeForecast({
      question: 'across all quests this week',
      linkedEntities: [{ kind: 'quest', id: 'q1', name: 'Q' }],
    });
    expect(classifyCrossCuttingForecast(linkedQuest)).toBeNull();
    const linkedHabit = makeForecast({
      question: 'category coverage',
      linkedEntities: [{ kind: 'habit', id: 'h1', name: 'H' }],
    });
    expect(classifyCrossCuttingForecast(linkedHabit)).toBeNull();
  });

  it('classifies velocity (across all / ≥N tasks)', () => {
    const f = makeForecast({
      question: 'Will user complete ≥5 tasks across all quests this week?',
      linkedEntities: [{ kind: 'season', id: 's1', name: 'S' }],
    });
    expect(classifyCrossCuttingForecast(f)).toBe('velocity');
  });

  it('classifies category-balance', () => {
    const f = makeForecast({
      question: 'Will user log activity in ≥3 of 4 categories this week?',
      linkedEntities: [{ kind: 'season', id: 's1', name: 'S' }],
    });
    expect(classifyCrossCuttingForecast(f)).toBe('category');
  });

  it('classifies engagement', () => {
    const f = makeForecast({
      question: 'Will user log a weekly review next Sunday?',
      linkedEntities: [],
    });
    expect(classifyCrossCuttingForecast(f)).toBe('engagement');
  });

  it('returns null for unrelated phrasing without quest/habit links', () => {
    const f = makeForecast({
      question: 'Will the moon turn blue?',
      linkedEntities: [],
    });
    expect(classifyCrossCuttingForecast(f)).toBeNull();
  });
});

describe('plottableCrossCuttingForecasts', () => {
  it('returns matched cross-cutting forecasts sorted by horizon', () => {
    const a = makeForecast({
      id: 'a',
      question: '≥5 tasks across all this week',
      horizon: { until: '2026-05-04', days: 7 },
      linkedEntities: [{ kind: 'season', id: 's1', name: 'S' }],
    });
    const b = makeForecast({
      id: 'b',
      question: 'log a weekly review',
      horizon: { until: '2026-05-03', days: 6 },
      linkedEntities: [],
    });
    const linked = makeForecast({
      id: 'c',
      question: 'across all quests this week',
      linkedEntities: [{ kind: 'quest', id: 'q1', name: 'Q' }],
    });
    const out = plottableCrossCuttingForecasts([a, b, linked]);
    expect(out.map((x) => `${x.forecast.id}:${x.kind}`)).toEqual(['b:engagement', 'a:velocity']);
  });
});

describe('getOverdueItems', () => {
  it('returns active items with deadline before today, sorted by missedDays desc', () => {
    const quests = [
      makeQuest({ id: 'q1', deadline: '2026-04-20', status: 'active' }), // 6 days late
      makeQuest({ id: 'q2', deadline: '2026-04-25', status: 'active' }), // 1 day late
      makeQuest({ id: 'q3', deadline: '2026-04-10', status: 'completed' }), // not overdue (done)
      makeQuest({ id: 'q4', deadline: '2026-05-01', status: 'active' }), // future
      makeQuest({ id: 'q5', deadline: undefined, status: 'active' }), // no deadline
    ];
    const tasks = [
      makeTask({ id: 't1', deadline: '2026-04-22', status: 'todo' }), // 4 days late
    ];
    const out = getOverdueItems(quests, tasks, TODAY);
    expect(out.map((o) => `${o.kind}:${o.item.id}:${o.missedDays}`)).toEqual([
      'quest:q1:6',
      'task:t1:4',
      'quest:q2:1',
    ]);
  });

  it('returns empty when no overdue', () => {
    const quests = [makeQuest({ deadline: '2026-12-01' })];
    expect(getOverdueItems(quests, [], TODAY)).toEqual([]);
  });
});
