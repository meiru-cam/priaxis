/**
 * Task 10 — habit-slice telemetry emit tests.
 *
 * Verifies that each habit mutator emits the correct canonical event via
 * emitEntityEvent. Uses vi.spyOn rather than vi.mock because setup-rtl.ts
 * pre-initialises useGameStore (singleton) before any test file runs, so
 * habit-slice.ts is already bound to the real emit module by the time the test
 * file is evaluated. vi.spyOn intercepts the live ESM binding correctly.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as emitMod from '../../lib/telemetry/emit';
import { useGameStore } from '../../stores/game-store';
import type { Habit } from '../../types/task';
import type { TelemetryAction, TelemetryEntityRef } from '../../lib/telemetry/types';

type AddHabitInput = Omit<Habit, 'id' | 'createdAt' | 'streak' | 'longestStreak' | 'totalCompletions' | 'completionHistory'>;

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

function addSampleHabit(overrides: Partial<AddHabitInput> = {}): string {
  const base: AddHabitInput = {
    name: 'Test Habit',
    frequencyType: 'daily',
    active: true,
  };
  const id = useGameStore.getState().addHabit({ ...base, ...overrides });
  spy.mockClear(); // clear the addHabit emit so subsequent checks are clean
  return id;
}

describe('habit-slice telemetry', () => {
  it('emits habit created on addHabit', () => {
    useGameStore.getState().addHabit({
      name: 'New Habit',
      frequencyType: 'daily',
      active: true,
    });
    const createdCall = getCalls().find((c) => c[2] === 'created');
    expect(createdCall).toBeDefined();
    expect(createdCall![1]).toMatchObject({ type: 'habit' });
    expect(createdCall![0]).toBe('user');
  });

  it('emits updated with a real diff when a tracked field changes', () => {
    const id = addSampleHabit({ name: 'Original Habit' });

    useGameStore.getState().updateHabit(id, { name: 'Renamed Habit' });
    const updCall = getCalls().find((c) => c[2] === 'updated');
    expect(updCall).toBeDefined();
    const extra = updCall![3] as { diff: { name: { from: string; to: string } } };
    expect(extra.diff).toBeDefined();
    expect(extra.diff.name).toEqual({ from: 'Original Habit', to: 'Renamed Habit' });
  });

  it('does NOT emit updated when there is no diff on tracked fields', () => {
    const id = addSampleHabit({ name: 'Static Habit' });

    // Update with a non-tracked field only — no diff expected
    useGameStore.getState().updateHabit(id, { emoji: '🌟' });
    expect(getCalls().some((c) => c[2] === 'updated')).toBe(false);
  });

  it('emits deleted with a snapshot on deleteHabit', () => {
    const id = addSampleHabit({ name: 'To Delete' });
    useGameStore.getState().deleteHabit(id);
    const delCall = getCalls().find((c) => c[2] === 'deleted');
    expect(delCall).toBeDefined();
    expect((delCall![3] as { snapshot: Habit }).snapshot.id).toBe(id);
  });

  it('deleted event actor is user', () => {
    const id = addSampleHabit({ name: 'Actor Check' });
    useGameStore.getState().deleteHabit(id);
    const delCall = getCalls().find((c) => c[2] === 'deleted');
    expect(delCall).toBeDefined();
    expect(delCall![0]).toBe('user');
  });

  it('emits checkin event on checkInHabit', () => {
    const id = addSampleHabit({ name: 'Check In Habit', effort: 'quick' });
    useGameStore.getState().checkInHabit(id);
    const checkinCall = getCalls().find((c) => c[2] === 'checkin');
    expect(checkinCall).toBeDefined();
    expect(checkinCall![1]).toMatchObject({ type: 'habit', id });
    expect(checkinCall![0]).toBe('user');
  });

  it('checkin event entity name matches habit name', () => {
    const id = addSampleHabit({ name: 'Named Habit' });
    useGameStore.getState().checkInHabit(id);
    const checkinCall = getCalls().find((c) => c[2] === 'checkin');
    expect(checkinCall).toBeDefined();
    expect(checkinCall![1].name).toBe('Named Habit');
  });
});
