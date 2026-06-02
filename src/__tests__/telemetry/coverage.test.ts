/**
 * Task 17 — regression guard: verifies every entity mutator emits at least one
 * telemetry event with the expected (entity.type, action) pair.
 *
 * If a future mutator is added without an emitEntityEvent call, or an existing
 * emit is renamed/removed, this test will fail.
 *
 * Uses vi.spyOn (not vi.mock) because setup-rtl.ts pre-initialises useGameStore
 * (singleton) before any test file runs, so the slices are already bound to the
 * real emit module by evaluation time.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as emitMod from '../../lib/telemetry/emit';
import { useGameStore } from '../../stores/game-store';
import type { RewardSticker } from '../../types/task';
import type { TelemetryAction, TelemetryEntityRef } from '../../lib/telemetry/types';

type EmitCall = [string, TelemetryEntityRef, TelemetryAction, Record<string, unknown>?];

const initial = useGameStore.getState();

let spy: ReturnType<typeof vi.fn>;
let calls: EmitCall[];

beforeEach(() => {
  useGameStore.setState(initial);
  calls = [];
  spy = vi.spyOn(emitMod, 'emitEntityEvent').mockImplementation((...args: unknown[]) => {
    calls.push(args as unknown as EmitCall);
  });
});

afterEach(() => {
  spy.mockRestore();
});

function seen(): Set<string> {
  return new Set(calls.map((c) => `${c[1].type}.${c[2]}`));
}

// ---------------------------------------------------------------------------
// Helpers — reuse the exact seeding patterns from per-slice tests
// ---------------------------------------------------------------------------

function addSampleTask(overrides: Record<string, unknown> = {}): string {
  const id = useGameStore.getState().addTask({
    name: 'Coverage Task',
    description: '',
    important: false,
    effort: 'quick',
    taskType: 'creative',
    linkType: 'none',
    ...overrides,
  });
  calls = []; // reset after seed
  return id;
}

function addSampleQuest(overrides: Record<string, unknown> = {}): string {
  const id = useGameStore.getState().addQuest({
    title: 'Coverage Quest',
    progressType: 'percentage',
    progress: 0,
    status: 'active',
    important: false,
    ...overrides,
  });
  calls = [];
  return id;
}

function addSampleSeason(overrides: Record<string, unknown> = {}): string {
  const id = useGameStore.getState().addSeason({
    name: 'Coverage Season',
    category: 'career',
    values: ['career'],
    status: 'active',
    startDate: '2026-01-01',
    ...overrides,
  });
  calls = [];
  return id;
}

function addSampleHabit(overrides: Record<string, unknown> = {}): string {
  const id = useGameStore.getState().addHabit({
    name: 'Coverage Habit',
    frequencyType: 'daily',
    active: true,
    ...overrides,
  });
  calls = [];
  return id;
}

function seedSticker(overrides: Partial<RewardSticker> = {}): string {
  const id = `reward_cov_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const sticker: RewardSticker = {
    id,
    rawText: 'drink 1 milk tea',
    verb: 'drink',
    object: 'milk tea',
    quantity: 1,
    status: 'available',
    createdAt: new Date().toISOString(),
    x: 0,
    y: 0,
    rotation: 0,
    zIndex: 1,
    ...overrides,
  };
  useGameStore.setState((state) => ({
    rewards: { ...state.rewards, pool: [sticker, ...(state.rewards.pool || [])] },
  }));
  calls = [];
  return id;
}

// ---------------------------------------------------------------------------
// Test groups — one it() per entity type for clear failure messages
// ---------------------------------------------------------------------------

describe('telemetry coverage guard', () => {
  it('task mutators emit all expected (type.action) pairs', () => {
    // created
    useGameStore.getState().addTask({
      name: 'T',
      description: '',
      important: false,
      effort: 'quick',
      taskType: 'creative',
      linkType: 'none',
    });
    expect(seen().has('task.created')).toBe(true);

    // updated
    const id = addSampleTask({ name: 'Original' });
    useGameStore.getState().updateTask(id, { name: 'Renamed' });
    expect(seen().has('task.updated')).toBe(true);

    // started
    calls = [];
    useGameStore.getState().startTask(id);
    expect(seen().has('task.started')).toBe(true);

    // archived
    calls = [];
    useGameStore.getState().archiveTask(id);
    expect(seen().has('task.archived')).toBe(true);

    // unarchived
    calls = [];
    useGameStore.getState().unarchiveTask(id);
    expect(seen().has('task.unarchived')).toBe(true);

    // completed
    calls = [];
    useGameStore.getState().completeTask(id);
    expect(seen().has('task.completed')).toBe(true);

    // deleted
    const id2 = addSampleTask();
    calls = [];
    useGameStore.getState().deleteTask(id2);
    expect(seen().has('task.deleted')).toBe(true);
  });

  it('quest mutators emit all expected (type.action) pairs', () => {
    // created
    useGameStore.getState().addQuest({
      title: 'New Quest',
      progressType: 'percentage',
      progress: 0,
      status: 'active',
      important: false,
    });
    expect(seen().has('quest.created')).toBe(true);

    // updated
    const id = addSampleQuest({ title: 'Original Quest' });
    useGameStore.getState().updateQuest(id, { title: 'Renamed Quest' });
    expect(seen().has('quest.updated')).toBe(true);

    // completed via status transition
    calls = [];
    useGameStore.getState().updateQuest(id, { status: 'completed' });
    expect(seen().has('quest.completed')).toBe(true);

    // archived
    const id2 = addSampleQuest();
    calls = [];
    useGameStore.getState().archiveQuest(id2);
    expect(seen().has('quest.archived')).toBe(true);

    // unarchived
    calls = [];
    useGameStore.getState().unarchiveQuest(id2);
    expect(seen().has('quest.unarchived')).toBe(true);

    // deleted
    const id3 = addSampleQuest();
    calls = [];
    useGameStore.getState().deleteQuest(id3);
    expect(seen().has('quest.deleted')).toBe(true);
  });

  it('season mutators emit all expected (type.action) pairs', () => {
    // created
    useGameStore.getState().addSeason({
      name: 'New Season',
      category: 'career',
      values: ['career'],
      status: 'active',
      startDate: '2026-01-01',
    });
    expect(seen().has('season.created')).toBe(true);

    // updated
    const id = addSampleSeason({ name: 'Original Season' });
    useGameStore.getState().updateSeason(id, { name: 'Renamed Season' });
    expect(seen().has('season.updated')).toBe(true);

    // completed via status transition
    calls = [];
    useGameStore.getState().updateSeason(id, { status: 'completed' });
    expect(seen().has('season.completed')).toBe(true);

    // deleted
    const id2 = addSampleSeason();
    calls = [];
    useGameStore.getState().deleteSeason(id2);
    expect(seen().has('season.deleted')).toBe(true);
  });

  it('habit mutators emit all expected (type.action) pairs', () => {
    // created
    useGameStore.getState().addHabit({
      name: 'New Habit',
      frequencyType: 'daily',
      active: true,
    });
    expect(seen().has('habit.created')).toBe(true);

    // updated
    const id = addSampleHabit({ name: 'Original Habit' });
    useGameStore.getState().updateHabit(id, { name: 'Renamed Habit' });
    expect(seen().has('habit.updated')).toBe(true);

    // checkin
    calls = [];
    useGameStore.getState().checkInHabit(id);
    expect(seen().has('habit.checkin')).toBe(true);

    // deleted
    const id2 = addSampleHabit();
    calls = [];
    useGameStore.getState().deleteHabit(id2);
    expect(seen().has('habit.deleted')).toBe(true);
  });

  it('reward mutators emit all expected (type.action) pairs', () => {
    // created — mint via task completion with a reward text
    const taskId = useGameStore.getState().addTask({
      name: 'Task With Reward',
      effort: 'quick',
      taskType: 'creative',
      linkType: 'none',
      important: false,
      reward: 'eat 1 cookie',
    });
    calls = [];
    useGameStore.getState().completeTask(taskId);
    expect(seen().has('reward.created')).toBe(true);

    // redeemed
    const stickerId = seedSticker();
    useGameStore.getState().redeemRewardSticker(stickerId);
    expect(seen().has('reward.redeemed')).toBe(true);

    // restored
    calls = [];
    const sticker2Id = seedSticker({ status: 'redeemed', redeemedAt: new Date().toISOString() });
    useGameStore.getState().restoreRewardSticker(sticker2Id);
    expect(seen().has('reward.restored')).toBe(true);

    // deleted
    calls = [];
    const sticker3Id = seedSticker();
    useGameStore.getState().deleteRewardSticker(sticker3Id);
    expect(seen().has('reward.deleted')).toBe(true);
  });
});
