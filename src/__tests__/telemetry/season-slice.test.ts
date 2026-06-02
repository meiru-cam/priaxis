/**
 * Task 9 — season-slice telemetry emit tests.
 *
 * Verifies that each season mutator emits the correct canonical event via
 * emitEntityEvent. Uses vi.spyOn rather than vi.mock because setup-rtl.ts
 * pre-initialises useGameStore (singleton) before any test file runs, so
 * season-slice.ts is already bound to the real emit module by the time the test
 * file is evaluated. vi.spyOn intercepts the live ESM binding correctly.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as emitMod from '../../lib/telemetry/emit';
import { useGameStore } from '../../stores/game-store';
import type { Season } from '../../types/task';
import type { TelemetryAction, TelemetryEntityRef } from '../../lib/telemetry/types';

type AddSeasonInput = Omit<Season, 'id' | 'createdAt'>;

// Shape of each spy call: [actor, entity, action, extra?]
type EmitCall = [string, TelemetryEntityRef, TelemetryAction, Record<string, unknown>?];

const initial = useGameStore.getState();

let spy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  useGameStore.setState(initial);
  spy = vi.spyOn(emitMod, 'emitEntityEvent').mockImplementation(() => {});
});

afterEach(() => {
  spy.mockRestore();
});

function getCalls(): EmitCall[] {
  return spy.mock.calls as unknown as EmitCall[];
}

function addSampleSeason(overrides: Partial<AddSeasonInput> = {}): string {
  const base: AddSeasonInput = {
    name: 'Test Season',
    category: 'career',
    values: ['career'],
    status: 'active',
    startDate: '2026-01-01',
  };
  const id = useGameStore.getState().addSeason({ ...base, ...overrides });
  spy.mockClear(); // clear the addSeason emit so subsequent checks are clean
  return id;
}

describe('season-slice telemetry', () => {
  it('emits season created on addSeason', () => {
    useGameStore.getState().addSeason({
      name: 'New Season',
      category: 'career',
      values: ['career'],
      status: 'active',
      startDate: '2026-01-01',
    });
    const createdCall = getCalls().find((c) => c[2] === 'created');
    expect(createdCall).toBeDefined();
    expect(createdCall![1]).toMatchObject({ type: 'season' });
  });

  it('emits updated with a real diff when a tracked field changes', () => {
    const id = addSampleSeason({ name: 'Original Season' });

    useGameStore.getState().updateSeason(id, { name: 'Renamed Season' });
    const updCall = getCalls().find((c) => c[2] === 'updated');
    expect(updCall).toBeDefined();
    // Must carry a real {from, to} diff — NOT a updatedFields array
    const extra = updCall![3] as { diff: { name: { from: string; to: string } } };
    expect(extra.diff).toBeDefined();
    expect(extra.diff.name).toEqual({ from: 'Original Season', to: 'Renamed Season' });
  });

  it('does NOT emit updated when there is no diff on tracked fields', () => {
    const id = addSampleSeason({ name: 'Static Season' });

    // Update with a non-tracked field only — no diff expected from the season slice.
    // We filter to actor 'user' to exclude mirror calls emitted by planner-store
    // with actor 'system' (those carry plannerType in meta, not a real field diff).
    useGameStore.getState().updateSeason(id, { context: 'some context' });
    expect(getCalls().some((c) => c[0] === 'user' && c[2] === 'updated')).toBe(false);
  });

  it('emits a DISTINCT completed event on active → completed transition', () => {
    const id = addSampleSeason({ name: 'Season to Complete', status: 'active' });

    useGameStore.getState().updateSeason(id, { status: 'completed' });
    expect(getCalls().some((c) => c[2] === 'completed' && c[1].type === 'season')).toBe(true);
  });

  it('does NOT emit a second completed when already completed', () => {
    const id = addSampleSeason({ name: 'Already Done', status: 'active' });

    // First transition: active → completed
    useGameStore.getState().updateSeason(id, { status: 'completed' });
    spy.mockClear();

    // Second call: completed → completed (no-op transition)
    useGameStore.getState().updateSeason(id, { status: 'completed' });
    expect(getCalls().some((c) => c[2] === 'completed')).toBe(false);
  });

  it('emits deleted with a snapshot on deleteSeason', () => {
    const id = addSampleSeason({ name: 'To Delete' });
    useGameStore.getState().deleteSeason(id);
    const delCall = getCalls().find((c) => c[2] === 'deleted');
    expect(delCall).toBeDefined();
    expect((delCall![3] as { snapshot: Season }).snapshot.id).toBe(id);
  });

  it('deleted event actor is user', () => {
    const id = addSampleSeason({ name: 'Actor Check' });
    useGameStore.getState().deleteSeason(id);
    const delCall = getCalls().find((c) => c[2] === 'deleted');
    expect(delCall).toBeDefined();
    expect(delCall![0]).toBe('user');
  });
});
