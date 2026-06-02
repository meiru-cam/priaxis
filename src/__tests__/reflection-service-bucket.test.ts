// src/__tests__/reflection-service-bucket.test.ts
//
// Bucket logic in computeValueAlignment / computeValueArc — covers the
// "missing details.value goes to unassignedXp" defensive fallback.
import { describe, it, expect } from 'vitest';
import {
  computeValueAlignment,
  computeValueArc,
} from '../services/reflection-service';
import type { GameEvent } from '../types/event';
import type { ValueTag } from '../types/reflection';

function xpEvent(opts: {
  timestamp: string;
  xp: number;
  value?: ValueTag;
  skill?: string;
}): GameEvent {
  return {
    id: 'evt-' + Math.random().toString(36).slice(2, 11),
    type: 'skill.xp.v2',
    timestamp: opts.timestamp,
    entity: { type: 'task', id: 't', name: '' },
    details: {
      skill: opts.skill ?? 'Some Skill',
      xp: opts.xp,
      ...(opts.value ? { value: opts.value } : {}),
    },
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

describe('computeValueAlignment bucketing', () => {
  const range = {
    start: new Date('2026-05-01T00:00:00Z'),
    end: new Date('2026-05-31T00:00:00Z'),
  };

  it('buckets tagged events into xpByValue by ValueTag', () => {
    const events = [
      xpEvent({ timestamp: '2026-05-10T12:00:00Z', xp: 5, value: 'career' }),
      xpEvent({ timestamp: '2026-05-12T12:00:00Z', xp: 3, value: 'career' }),
      xpEvent({ timestamp: '2026-05-15T12:00:00Z', xp: 2, value: 'curiosity' }),
    ];

    const result = computeValueAlignment(range, events);

    expect(result.xpByValue.career).toBe(8);
    expect(result.xpByValue.curiosity).toBe(2);
    expect(result.unassignedXp ?? 0).toBe(0);
    expect(result.dominantValue).toBe('career');
  });

  it('routes events missing details.value into unassignedXp', () => {
    const events = [
      xpEvent({ timestamp: '2026-05-10T12:00:00Z', xp: 5, value: 'career' }),
      xpEvent({ timestamp: '2026-05-12T12:00:00Z', xp: 7 }), // no value
      xpEvent({ timestamp: '2026-05-15T12:00:00Z', xp: 4 }), // no value
    ];

    const result = computeValueAlignment(range, events);

    expect(result.xpByValue.career).toBe(5);
    expect(result.unassignedXp).toBe(11);
  });

  it('treats invalid value strings as unassigned, not tagged', () => {
    const events = [
      xpEvent({
        timestamp: '2026-05-10T12:00:00Z',
        xp: 9,
        // Cast: deliberately injecting a non-ValueTag string to test runtime guard.
        value: 'made-up-value' as unknown as ValueTag,
      }),
    ];

    const result = computeValueAlignment(range, events);

    expect(result.unassignedXp).toBe(9);
    for (const v of Object.values(result.xpByValue)) expect(v).toBe(0);
  });

  it('drops events outside the date range', () => {
    const events = [
      xpEvent({ timestamp: '2026-04-30T12:00:00Z', xp: 100, value: 'career' }),
      xpEvent({ timestamp: '2026-06-01T12:00:00Z', xp: 100, value: 'career' }),
      xpEvent({ timestamp: '2026-05-15T12:00:00Z', xp: 1, value: 'career' }),
    ];

    const result = computeValueAlignment(range, events);

    expect(result.xpByValue.career).toBe(1);
  });
});

describe('computeValueArc bucketing', () => {
  it('buckets tagged events into the matching monthly row', () => {
    const events = [
      xpEvent({ timestamp: '2026-01-15T12:00:00Z', xp: 4, value: 'career' }),
      xpEvent({ timestamp: '2026-03-20T12:00:00Z', xp: 6, value: 'career' }),
      xpEvent({ timestamp: '2026-03-22T12:00:00Z', xp: 2, value: 'curiosity' }),
    ];

    const arc = computeValueArc(2026, events);

    const careerRow = arc.rows.find((r) => r.value === 'career')!;
    expect(careerRow.monthlyXp[0]).toBe(4); // January (index 0)
    expect(careerRow.monthlyXp[2]).toBe(6); // March (index 2)

    const curiosityRow = arc.rows.find((r) => r.value === 'curiosity')!;
    expect(curiosityRow.monthlyXp[2]).toBe(2);

    expect(arc.unassignedXp ?? 0).toBe(0);
  });

  it('accumulates untagged events into unassignedXp at top level', () => {
    const events = [
      xpEvent({ timestamp: '2026-05-10T12:00:00Z', xp: 5, value: 'career' }),
      xpEvent({ timestamp: '2026-05-12T12:00:00Z', xp: 8 }), // untagged
      xpEvent({ timestamp: '2026-08-12T12:00:00Z', xp: 3 }), // untagged
    ];

    const arc = computeValueArc(2026, events);

    expect(arc.unassignedXp).toBe(11);
    const careerRow = arc.rows.find((r) => r.value === 'career')!;
    expect(careerRow.monthlyXp[4]).toBe(5); // May (index 4)
  });

  it('ignores events outside the target year', () => {
    const events = [
      xpEvent({ timestamp: '2025-12-31T12:00:00Z', xp: 50, value: 'career' }),
      xpEvent({ timestamp: '2027-01-01T12:00:00Z', xp: 50, value: 'career' }),
      xpEvent({ timestamp: '2026-05-15T12:00:00Z', xp: 1, value: 'career' }),
    ];

    const arc = computeValueArc(2026, events);

    const total = arc.rows
      .find((r) => r.value === 'career')!
      .monthlyXp.reduce((a, b) => a + b, 0);
    expect(total).toBe(1);
  });
});
