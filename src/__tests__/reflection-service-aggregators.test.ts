// src/__tests__/reflection-service-aggregators.test.ts
//
// Per-period aggregator helpers used by MonthPane / QuarterPane / YearPane.
// All helpers are pure: they take already-fetched events/quests/seasons + a
// DateRange and return rolled-up stats. No store access.
import { describe, it, expect } from 'vitest';
import {
  computeXpInRange,
  computeXpBySkillInRange,
  computeQuestsInRange,
  computeSeasonsTouchingRange,
  computeMonthQuestProgressDelta,
} from '../services/reflection-service';
import type { GameEvent } from '../types/event';
import type { CustomTask, MainQuest, Season } from '../types/task';

function xpEvent(opts: { timestamp: string; xp: number; skill?: string }): GameEvent {
  return {
    id: 'evt-' + Math.random().toString(36).slice(2, 11),
    type: 'skill.xp.v2',
    timestamp: opts.timestamp,
    entity: { type: 'task', id: 't', name: '' },
    details: { skill: opts.skill ?? 'Some Skill', xp: opts.xp },
    relations: {
      causes: [],
      causedBy: [],
      subevents: [],
      parentEvent: null,
      before: [],
      after: [],
      concurrent: [],
    },
    analysis: null,
  };
}

const range = {
  start: new Date('2026-05-01T00:00:00Z'),
  end: new Date('2026-05-31T00:00:00Z'),
};

describe('computeXpInRange', () => {
  it('sums skill.xp.v2 XP within the range', () => {
    const events = [
      xpEvent({ timestamp: '2026-05-10T12:00:00Z', xp: 5 }),
      xpEvent({ timestamp: '2026-05-12T12:00:00Z', xp: 3 }),
      xpEvent({ timestamp: '2026-05-20T12:00:00Z', xp: 7 }),
    ];
    expect(computeXpInRange(events, range)).toBe(15);
  });

  it('ignores events outside the range', () => {
    const events = [
      xpEvent({ timestamp: '2026-04-30T12:00:00Z', xp: 100 }),
      xpEvent({ timestamp: '2026-06-01T12:00:00Z', xp: 100 }),
      xpEvent({ timestamp: '2026-05-15T12:00:00Z', xp: 4 }),
    ];
    expect(computeXpInRange(events, range)).toBe(4);
  });

  it('returns 0 for empty events', () => {
    expect(computeXpInRange([], range)).toBe(0);
  });

  it('ignores non-skill events', () => {
    const noise: GameEvent = {
      id: 'evt-x',
      type: 'task.completed',
      timestamp: '2026-05-10T12:00:00Z',
      entity: { type: 'task', id: 't', name: '' },
      details: { xp: 99 },
      relations: {
        causes: [],
        causedBy: [],
        subevents: [],
        parentEvent: null,
        before: [],
        after: [],
        concurrent: [],
      },
      analysis: null,
    };
    expect(computeXpInRange([noise], range)).toBe(0);
  });
});

describe('computeXpBySkillInRange', () => {
  it('groups XP by skill name and returns descending by XP', () => {
    const events = [
      xpEvent({ timestamp: '2026-05-10T12:00:00Z', xp: 2, skill: 'Writing' }),
      xpEvent({ timestamp: '2026-05-12T12:00:00Z', xp: 8, skill: 'Systems' }),
      xpEvent({ timestamp: '2026-05-20T12:00:00Z', xp: 4, skill: 'Writing' }),
    ];
    const out = computeXpBySkillInRange(events, range);
    expect(out).toEqual([
      { skill: 'Systems', xp: 8 },
      { skill: 'Writing', xp: 6 },
    ]);
  });

  it('drops events with empty skill names', () => {
    const events = [
      xpEvent({ timestamp: '2026-05-10T12:00:00Z', xp: 2, skill: 'Writing' }),
      xpEvent({ timestamp: '2026-05-12T12:00:00Z', xp: 8, skill: '' }),
    ];
    const out = computeXpBySkillInRange(events, range);
    expect(out).toEqual([{ skill: 'Writing', xp: 2 }]);
  });

  it('returns empty array when no matching events', () => {
    expect(computeXpBySkillInRange([], range)).toEqual([]);
  });
});

function makeQuest(overrides: Partial<MainQuest>): MainQuest {
  return {
    id: 'q' + Math.random().toString(36).slice(2, 7),
    title: 'Quest',
    progress: 0,
    status: 'active',
    createdAt: '2026-04-01T00:00:00Z',
    ...overrides,
  } as MainQuest;
}

describe('computeQuestsInRange', () => {
  it('splits quests into completed-in-range vs active', () => {
    const quests = [
      makeQuest({ id: 'a', status: 'completed', completedAt: '2026-05-10T12:00:00Z' }),
      makeQuest({ id: 'b', status: 'completed', completedAt: '2026-04-15T12:00:00Z' }), // out of range
      makeQuest({ id: 'c', status: 'active' }),
      makeQuest({ id: 'd', status: 'completed', completedAt: '2026-05-25T12:00:00Z' }),
    ];
    const out = computeQuestsInRange(quests, range);
    expect(out.completed.map((q) => q.id).sort()).toEqual(['a', 'd']);
    expect(out.active.map((q) => q.id).sort()).toEqual(['b', 'c']);
  });

  it('returns empty arrays for empty input', () => {
    const out = computeQuestsInRange([], range);
    expect(out.completed).toEqual([]);
    expect(out.active).toEqual([]);
  });
});

function makeSeason(overrides: Partial<Season>): Season {
  return {
    id: 's' + Math.random().toString(36).slice(2, 7),
    name: 'Season',
    category: 'career',
    values: ['career'],
    startDate: '2026-04-01',
    status: 'active',
    createdAt: '2026-04-01T00:00:00Z',
    ...overrides,
  };
}

describe('computeSeasonsTouchingRange', () => {
  it('returns seasons whose range overlaps with the query range', () => {
    const seasons = [
      makeSeason({ id: 'overlap-start', startDate: '2026-04-15', endDate: '2026-05-10' }),
      makeSeason({ id: 'fully-inside', startDate: '2026-05-05', endDate: '2026-05-20' }),
      makeSeason({ id: 'overlap-end', startDate: '2026-05-25', endDate: '2026-06-10' }),
      makeSeason({ id: 'before', startDate: '2026-01-01', endDate: '2026-02-01' }),
      makeSeason({ id: 'after', startDate: '2026-07-01', endDate: '2026-08-01' }),
    ];
    const out = computeSeasonsTouchingRange(seasons, range);
    expect(out.map((s) => s.id).sort()).toEqual(
      ['fully-inside', 'overlap-end', 'overlap-start'],
    );
  });

  it('treats open-ended seasons as overlapping if they started before range end', () => {
    const seasons = [
      makeSeason({ id: 'open-during', startDate: '2026-05-10' }), // no endDate
      makeSeason({ id: 'open-after', startDate: '2026-06-15' }),
    ];
    const out = computeSeasonsTouchingRange(seasons, range);
    expect(out.map((s) => s.id)).toEqual(['open-during']);
  });
});

function makeTask(overrides: Partial<CustomTask> = {}): CustomTask {
  return {
    id: 't' + Math.random().toString(36).slice(2, 7),
    name: 'Task',
    taskType: 'tax',
    effort: 'quick',
    important: false,
    linkType: 'mainQuest',
    completed: false,
    createdAt: '2026-04-01T00:00:00Z',
    status: 'todo',
    ...overrides,
  } as CustomTask;
}

describe('computeMonthQuestProgressDelta', () => {
  it('excludes quests completed strictly before the month start', () => {
    const quests = [
      makeQuest({ id: 'qOld', status: 'completed', completedAt: '2026-04-20T12:00:00Z' }),
    ];
    const tasks = [
      makeTask({ linkedMainQuestId: 'qOld', completed: true, completedAt: '2026-05-10T12:00:00Z' }),
      makeTask({ linkedMainQuestId: 'qOld', completed: false }),
    ];
    expect(computeMonthQuestProgressDelta(quests, tasks, range)).toBe(0);
  });

  it('includes a quest completed mid-month with delta = inMonth/total', () => {
    const quests = [
      makeQuest({ id: 'qMid', status: 'completed', completedAt: '2026-05-20T12:00:00Z' }),
    ];
    const tasks = [
      makeTask({ linkedMainQuestId: 'qMid', completed: true, completedAt: '2026-04-15T12:00:00Z' }),
      makeTask({ linkedMainQuestId: 'qMid', completed: true, completedAt: '2026-05-05T12:00:00Z' }),
      makeTask({ linkedMainQuestId: 'qMid', completed: true, completedAt: '2026-05-18T12:00:00Z' }),
      makeTask({ linkedMainQuestId: 'qMid', completed: false }),
    ];
    expect(computeMonthQuestProgressDelta(quests, tasks, range)).toBe(0.5);
  });

  it('yields 0 when all tasks completed before monthStart', () => {
    const quests = [makeQuest({ id: 'qPast', status: 'active' })];
    const tasks = [
      makeTask({ linkedMainQuestId: 'qPast', completed: true, completedAt: '2026-03-01T00:00:00Z' }),
      makeTask({ linkedMainQuestId: 'qPast', completed: true, completedAt: '2026-04-15T00:00:00Z' }),
    ];
    expect(computeMonthQuestProgressDelta(quests, tasks, range)).toBe(0);
  });

  it('skips quests with zero linked tasks (does not affect denominator)', () => {
    const quests = [
      makeQuest({ id: 'qEmpty', status: 'active' }),
      makeQuest({ id: 'qReal', status: 'active' }),
    ];
    const tasks = [
      makeTask({ linkedMainQuestId: 'qReal', completed: true, completedAt: '2026-05-10T12:00:00Z' }),
      makeTask({ linkedMainQuestId: 'qReal', completed: false }),
    ];
    expect(computeMonthQuestProgressDelta(quests, tasks, range)).toBe(0.5);
  });

  it('returns 0 for an empty quest pool', () => {
    expect(computeMonthQuestProgressDelta([], [], range)).toBe(0);
  });

  it('averages mixed deltas across multiple quests', () => {
    const quests = [
      makeQuest({ id: 'qA', status: 'active' }),
      makeQuest({ id: 'qB', status: 'completed', completedAt: '2026-05-25T12:00:00Z' }),
      makeQuest({ id: 'qC', status: 'completed', completedAt: '2026-03-10T12:00:00Z' }), // excluded
    ];
    const tasks = [
      // qA: 1/4 in-month
      makeTask({ linkedMainQuestId: 'qA', completed: true, completedAt: '2026-05-02T12:00:00Z' }),
      makeTask({ linkedMainQuestId: 'qA', completed: false }),
      makeTask({ linkedMainQuestId: 'qA', completed: true, completedAt: '2026-04-01T12:00:00Z' }),
      makeTask({ linkedMainQuestId: 'qA', completed: false }),
      // qB: 2/2 in-month
      makeTask({ linkedMainQuestId: 'qB', completed: true, completedAt: '2026-05-10T12:00:00Z' }),
      makeTask({ linkedMainQuestId: 'qB', completed: true, completedAt: '2026-05-20T12:00:00Z' }),
      // qC: ignored (completed before month)
      makeTask({ linkedMainQuestId: 'qC', completed: true, completedAt: '2026-05-15T12:00:00Z' }),
    ];
    // Average of (0.25, 1.0) = 0.625
    expect(computeMonthQuestProgressDelta(quests, tasks, range)).toBe(0.625);
  });
});
