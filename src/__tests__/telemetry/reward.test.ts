/**
 * Task 11 — reward lifecycle telemetry emit tests.
 *
 * Verifies that:
 *  - redeemRewardSticker emits 'redeemed' exactly once (idempotent second call emits nothing)
 *  - deleteRewardSticker emits 'deleted' with snapshot.id matching the sticker id
 *  - completing a task that grants a reward emits 'created' with provenance.source === 'task'
 *
 * Uses vi.spyOn (not vi.mock) because the store is a pre-init singleton.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as emitMod from '../../lib/telemetry/emit';
import { useGameStore } from '../../stores/game-store';
import type { TelemetryAction, TelemetryEntityRef } from '../../lib/telemetry/types';
import type { RewardSticker } from '../../types/task';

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

/** Seed a sticker directly into the pool and return its id. */
function seedSticker(overrides: Partial<RewardSticker> = {}): string {
  const id = `reward_test_${Date.now()}_${Math.random().toString(36).slice(2)}`;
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
  spy.mockClear(); // clear any setState-triggered emits
  return id;
}

describe('reward lifecycle telemetry', () => {
  // -----------------------------------------------------------------------
  // redeemRewardSticker
  // -----------------------------------------------------------------------
  it('emits redeemed exactly once on the first call', () => {
    const id = seedSticker();
    useGameStore.getState().redeemRewardSticker(id);
    const redeemedCalls = getCalls().filter((c) => c[2] === 'redeemed');
    expect(redeemedCalls).toHaveLength(1);
    expect(redeemedCalls[0][1]).toMatchObject({ type: 'reward', id });
    expect(redeemedCalls[0][0]).toBe('user');
  });

  it('does NOT emit redeemed a second time on idempotent redeem', () => {
    const id = seedSticker();
    useGameStore.getState().redeemRewardSticker(id);
    spy.mockClear();
    // Second call — sticker is already redeemed, should be a no-op
    useGameStore.getState().redeemRewardSticker(id);
    const redeemedCalls = getCalls().filter((c) => c[2] === 'redeemed');
    expect(redeemedCalls).toHaveLength(0);
  });

  it('redeemed event includes dwellMs in provenance when createdAt is set', () => {
    const createdAt = new Date(Date.now() - 5000).toISOString();
    const id = seedSticker({ createdAt });
    useGameStore.getState().redeemRewardSticker(id);
    const redeemedCall = getCalls().find((c) => c[2] === 'redeemed');
    expect(redeemedCall).toBeDefined();
    const provenance = (redeemedCall![3] as any)?.provenance;
    expect(provenance).toBeDefined();
    expect(typeof provenance.dwellMs).toBe('number');
    expect(provenance.dwellMs).toBeGreaterThan(0);
  });

  // -----------------------------------------------------------------------
  // restoreRewardSticker
  // -----------------------------------------------------------------------
  it('emits restored when a redeemed sticker is restored', () => {
    const id = seedSticker({ status: 'redeemed', redeemedAt: new Date().toISOString() });
    useGameStore.getState().restoreRewardSticker(id);
    const restoredCalls = getCalls().filter((c) => c[2] === 'restored');
    expect(restoredCalls).toHaveLength(1);
    expect(restoredCalls[0][1]).toMatchObject({ type: 'reward', id });
  });

  it('does NOT emit restored when sticker is not redeemed (idempotent guard)', () => {
    const id = seedSticker({ status: 'available' });
    useGameStore.getState().restoreRewardSticker(id);
    expect(getCalls().filter((c) => c[2] === 'restored')).toHaveLength(0);
  });

  // -----------------------------------------------------------------------
  // deleteRewardSticker
  // -----------------------------------------------------------------------
  it('emits deleted with snapshot.id matching the sticker id', () => {
    const id = seedSticker();
    useGameStore.getState().deleteRewardSticker(id);
    const deletedCall = getCalls().find((c) => c[2] === 'deleted');
    expect(deletedCall).toBeDefined();
    expect(deletedCall![1]).toMatchObject({ type: 'reward', id });
    expect((deletedCall![3] as any)?.snapshot?.id).toBe(id);
  });

  it('deleted event actor is user', () => {
    const id = seedSticker();
    useGameStore.getState().deleteRewardSticker(id);
    const deletedCall = getCalls().find((c) => c[2] === 'deleted');
    expect(deletedCall![0]).toBe('user');
  });

  // -----------------------------------------------------------------------
  // created — task pool-add site
  // -----------------------------------------------------------------------
  it('completing a task with a reward emits created with provenance.source === task', () => {
    // Add a task with a reward text
    const taskId = useGameStore.getState().addTask({
      name: 'Task With Reward',
      effort: 'quick',
      taskType: 'creative',
      linkType: 'none',
      important: false,
      reward: 'eat 1 cookie',
    });
    spy.mockClear(); // clear addTask emit

    useGameStore.getState().completeTask(taskId);

    const createdCalls = getCalls().filter((c) => c[2] === 'created' && c[1].type === 'reward');
    expect(createdCalls.length).toBeGreaterThanOrEqual(1);
    const provenance = (createdCalls[0][3] as any)?.provenance;
    expect(provenance).toBeDefined();
    expect(provenance.source).toBe('task');
    expect(provenance.aiSuggested).toBe(false);
  });

  it('created event entity has type reward', () => {
    const taskId = useGameStore.getState().addTask({
      name: 'Another Task',
      effort: 'quick',
      taskType: 'creative',
      linkType: 'none',
      important: false,
      reward: 'watch 1 movie',
    });
    spy.mockClear();
    useGameStore.getState().completeTask(taskId);
    const createdCalls = getCalls().filter((c) => c[2] === 'created' && c[1].type === 'reward');
    expect(createdCalls.length).toBeGreaterThanOrEqual(1);
    expect(createdCalls[0][1].type).toBe('reward');
  });
});
