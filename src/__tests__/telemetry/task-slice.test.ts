/**
 * Task 7 — task-slice telemetry emit tests.
 *
 * Verifies that each task mutator emits the correct canonical event via
 * emitEntityEvent. Uses vi.spyOn rather than vi.mock because setup-rtl.ts
 * pre-initialises useGameStore (singleton) before any test file runs, so
 * task-slice.ts is already bound to the real emit module by the time the test
 * file is evaluated. vi.spyOn intercepts the live ESM binding correctly.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as emitMod from '../../lib/telemetry/emit';
import { useGameStore } from '../../stores/game-store';
import type { CustomTask } from '../../types/task';
import type { TelemetryAction, TelemetryEntityRef } from '../../lib/telemetry/types';

type AddTaskInput = Omit<CustomTask, 'id' | 'createdAt' | 'completed' | 'status'>;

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

function addSampleTask(overrides: Partial<AddTaskInput> = {}): string {
  const base: AddTaskInput = {
    name: 'Test Task',
    description: '',
    important: false,
    effort: 'quick',
    taskType: 'creative',
    linkType: 'none',
  };
  const id = useGameStore.getState().addTask({ ...base, ...overrides });
  spy.mockClear(); // clear the addTask emit so subsequent checks are clean
  return id;
}

describe('task-slice telemetry', () => {
  it('emits task created on addTask', () => {
    useGameStore.getState().addTask({
      name: 'T',
      description: '',
      important: false,
      effort: 'quick',
      taskType: 'creative',
      linkType: 'none',
    });
    const createdCall = getCalls().find((c) => c[2] === 'created');
    expect(createdCall).toBeDefined();
    expect(createdCall![1]).toMatchObject({ type: 'task' });
  });

  it('emits updated with a diff, and nothing for a no-op update', () => {
    const id = addSampleTask({ name: 'Original' });

    useGameStore.getState().updateTask(id, { name: 'Renamed' });
    const updCall = getCalls().find((c) => c[2] === 'updated');
    expect(updCall).toBeDefined();
    expect((updCall![3] as { diff: { name: { from: string; to: string } } }).diff.name).toEqual({
      from: 'Original',
      to: 'Renamed',
    });

    spy.mockClear();
    useGameStore.getState().updateTask(id, { name: 'Renamed' }); // no change
    expect(getCalls().some((c) => c[2] === 'updated')).toBe(false);
  });

  it('emits deleted with a snapshot', () => {
    const id = addSampleTask({ name: 'To Delete' });
    useGameStore.getState().deleteTask(id);
    const delCall = getCalls().find((c) => c[2] === 'deleted');
    expect(delCall).toBeDefined();
    expect((delCall![3] as { snapshot: CustomTask }).snapshot.id).toBe(id);
  });

  it('emits started on startTask', () => {
    const id = addSampleTask();
    useGameStore.getState().startTask(id);
    expect(getCalls().some((c) => c[2] === 'started' && c[1].type === 'task')).toBe(true);
  });

  it('emits archived on archiveTask', () => {
    const id = addSampleTask();
    useGameStore.getState().archiveTask(id);
    expect(getCalls().some((c) => c[2] === 'archived' && c[1].type === 'task')).toBe(true);
  });

  it('emits unarchived on unarchiveTask', () => {
    const id = addSampleTask();
    useGameStore.getState().archiveTask(id);
    spy.mockClear();
    useGameStore.getState().unarchiveTask(id);
    expect(getCalls().some((c) => c[2] === 'unarchived' && c[1].type === 'task')).toBe(true);
  });

  it('emits completed on completeTask', () => {
    const id = addSampleTask();
    useGameStore.getState().completeTask(id);
    expect(getCalls().some((c) => c[2] === 'completed' && c[1].type === 'task')).toBe(true);
  });
});
