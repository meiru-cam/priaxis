import { describe, it, expect } from 'vitest';
import { capEvents } from '../stores/slices/event-slice';
import type { GameEvent } from '../types/event';

function ev(id: number, type: string): GameEvent {
  return { id: `e${id}`, type, timestamp: `2026-01-01T00:00:${String(id % 60).padStart(2, '0')}.000Z` } as GameEvent;
}

describe('capEvents', () => {
  it('returns events unchanged when under the cap', () => {
    const events = [ev(1, 'task.completed'), ev(2, 'skill.xp.v2')];
    expect(capEvents(events, 10)).toBe(events);
  });

  it('drops oldest non-XP events first when over the cap', () => {
    // 5 task events + cap of 3 → drop the 2 oldest task events.
    const events = [ev(1, 'task.completed'), ev(2, 'task.completed'), ev(3, 'task.completed'), ev(4, 'task.completed'), ev(5, 'task.completed')];
    const out = capEvents(events, 3);
    expect(out.map(e => e.id)).toEqual(['e3', 'e4', 'e5']);
  });

  it('never evicts skill.xp.v2 events even when over the cap', () => {
    // 3 XP credits interleaved with 4 task events; cap of 2.
    const events = [
      ev(1, 'skill.xp.v2'), ev(2, 'task.completed'), ev(3, 'task.completed'),
      ev(4, 'skill.xp.v2'), ev(5, 'task.completed'), ev(6, 'task.completed'),
      ev(7, 'skill.xp.v2'),
    ];
    const out = capEvents(events, 2);
    // All 3 XP credits survive; oldest non-XP dropped first.
    expect(out.filter(e => e.type === 'skill.xp.v2').map(e => e.id)).toEqual(['e1', 'e4', 'e7']);
    // Chronological order preserved across survivors.
    const ids = out.map(e => e.id);
    expect(ids).toEqual([...ids].sort());
  });

  it('keeps the most recent non-XP events alongside all XP events', () => {
    const events = [ev(1, 'task.completed'), ev(2, 'skill.xp.v2'), ev(3, 'task.completed'), ev(4, 'task.completed')];
    const out = capEvents(events, 2);
    // overflow = 2 → drop e1 and e3 (oldest non-XP); keep e2 (XP) + e4 (recent).
    expect(out.map(e => e.id)).toEqual(['e2', 'e4']);
  });
});
