/**
 * Task 8 — quest-slice telemetry emit tests.
 *
 * Verifies that each quest mutator emits the correct canonical event via
 * emitEntityEvent. Uses vi.spyOn rather than vi.mock because setup-rtl.ts
 * pre-initialises useGameStore (singleton) before any test file runs, so
 * quest-slice.ts is already bound to the real emit module by the time the test
 * file is evaluated. vi.spyOn intercepts the live ESM binding correctly.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as emitMod from '../../lib/telemetry/emit';
import { useGameStore } from '../../stores/game-store';
import type { MainQuest } from '../../types/task';
import type { TelemetryAction, TelemetryEntityRef } from '../../lib/telemetry/types';

type AddQuestInput = Omit<MainQuest, 'id' | 'createdAt'>;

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

function addSampleQuest(overrides: Partial<AddQuestInput> = {}): string {
  const base: AddQuestInput = {
    title: 'Test Quest',
    progressType: 'percentage',
    progress: 0,
    status: 'active',
    important: false,
  };
  const id = useGameStore.getState().addQuest({ ...base, ...overrides });
  spy.mockClear(); // clear the addQuest emit so subsequent checks are clean
  return id;
}

describe('quest-slice telemetry', () => {
  it('emits quest created on addQuest', () => {
    useGameStore.getState().addQuest({
      title: 'New Quest',
      progressType: 'percentage',
      progress: 0,
      status: 'active',
      important: false,
    });
    const createdCall = getCalls().find((c) => c[2] === 'created');
    expect(createdCall).toBeDefined();
    expect(createdCall![1]).toMatchObject({ type: 'quest' });
  });

  it('emits updated with a diff when a tracked field changes', () => {
    const id = addSampleQuest({ title: 'Original Title' });

    useGameStore.getState().updateQuest(id, { title: 'Renamed Quest' });
    const updCall = getCalls().find((c) => c[2] === 'updated');
    expect(updCall).toBeDefined();
    const diff = (updCall![3] as { diff: { title: { from: string; to: string } } }).diff;
    expect(diff.title).toEqual({ from: 'Original Title', to: 'Renamed Quest' });
  });

  it('does NOT emit updated when the update is a no-op', () => {
    const id = addSampleQuest({ title: 'Static Quest' });

    // Update with a non-tracked field only (no diff expected)
    useGameStore.getState().updateQuest(id, { description: 'some desc' });
    expect(getCalls().some((c) => c[2] === 'updated')).toBe(false);
  });

  it('emits completed on status transition to completed', () => {
    const id = addSampleQuest({ title: 'Quest to Complete', status: 'active' });

    useGameStore.getState().updateQuest(id, { status: 'completed' });
    expect(getCalls().some((c) => c[2] === 'completed' && c[1].type === 'quest')).toBe(true);
  });

  it('does NOT emit a second completed when already completed', () => {
    const id = addSampleQuest({ title: 'Already Done', status: 'active' });

    // First transition: active → completed
    useGameStore.getState().updateQuest(id, { status: 'completed' });
    spy.mockClear();

    // Second call: completed → completed (no-op transition)
    useGameStore.getState().updateQuest(id, { status: 'completed' });
    expect(getCalls().some((c) => c[2] === 'completed')).toBe(false);
  });

  it('emits deleted with a snapshot on deleteQuest', () => {
    const id = addSampleQuest({ title: 'To Delete' });
    useGameStore.getState().deleteQuest(id);
    const delCall = getCalls().find((c) => c[2] === 'deleted');
    expect(delCall).toBeDefined();
    expect((delCall![3] as { snapshot: MainQuest }).snapshot.id).toBe(id);
  });

  it('emits archived on archiveQuest', () => {
    const id = addSampleQuest();
    useGameStore.getState().archiveQuest(id);
    expect(getCalls().some((c) => c[2] === 'archived' && c[1].type === 'quest')).toBe(true);
  });

  it('emits unarchived on unarchiveQuest', () => {
    const id = addSampleQuest();
    useGameStore.getState().archiveQuest(id);
    spy.mockClear();
    useGameStore.getState().unarchiveQuest(id);
    expect(getCalls().some((c) => c[2] === 'unarchived' && c[1].type === 'quest')).toBe(true);
  });
});
