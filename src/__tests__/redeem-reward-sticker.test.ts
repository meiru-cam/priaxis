import { describe, it, expect } from 'vitest';
import { createTestGameStore } from './helpers/create-test-store';
import type { RewardSticker } from '../types/task';

function makeSticker(id = 's1'): RewardSticker {
  return {
    id,
    rawText: 'drink 1 coffee',
    verb: 'drink',
    object: 'coffee',
    quantity: 1,
    status: 'available',
    sourceType: 'task',
    sourceId: 't1',
    createdAt: '2026-04-12T00:00:00Z',
    x: 0,
    y: 0,
    rotation: 0,
    zIndex: 1,
  };
}

function makeStore() {
  const { store } = createTestGameStore({ persist: false });
  store.setState((s) => ({ rewards: { ...s.rewards, pool: [makeSticker()] } }));
  return store;
}

describe('redeemRewardSticker', () => {
  it('flips status to redeemed without any gold check', () => {
    const store = makeStore();
    const result = store.getState().redeemRewardSticker('s1');
    expect(result.success).toBe(true);
    const sticker = store.getState().rewards.pool?.find((s) => s.id === 's1');
    expect(sticker?.status).toBe('redeemed');
  });

  it('stamps redeemedAt with an ISO timestamp on redeem', () => {
    const store = makeStore();
    const before = Date.now();
    store.getState().redeemRewardSticker('s1');
    const sticker = store.getState().rewards.pool?.find((s) => s.id === 's1');
    expect(sticker?.redeemedAt).toBeTruthy();
    const ts = Date.parse(sticker!.redeemedAt!);
    expect(ts).toBeGreaterThanOrEqual(before);
  });

  it('returns failure for unknown sticker id', () => {
    const { store } = createTestGameStore({ persist: false });
    const result = store.getState().redeemRewardSticker('does-not-exist');
    expect(result.success).toBe(false);
    expect(result.reason).toBe('not_found');
  });

  it('is idempotent on an already-redeemed sticker (returns success but no re-stamp)', () => {
    const store = makeStore();
    store.getState().redeemRewardSticker('s1');
    const firstTs = store.getState().rewards.pool?.find((s) => s.id === 's1')?.redeemedAt;
    const result = store.getState().redeemRewardSticker('s1');
    const secondTs = store.getState().rewards.pool?.find((s) => s.id === 's1')?.redeemedAt;
    expect(result.success).toBe(true);
    expect(secondTs).toBe(firstTs);
  });
});

describe('restoreRewardSticker (un-redeem)', () => {
  it('flips a redeemed sticker back to available and clears redeemedAt', () => {
    const store = makeStore();
    store.getState().redeemRewardSticker('s1');
    const result = store.getState().restoreRewardSticker('s1');
    expect(result.success).toBe(true);
    const sticker = store.getState().rewards.pool?.find((s) => s.id === 's1');
    expect(sticker?.status).toBe('available');
    expect(sticker?.redeemedAt).toBeUndefined();
  });

  it('is a no-op on an already-available sticker (returns success without mutation)', () => {
    const store = makeStore();
    const before = store.getState().rewards.pool?.find((s) => s.id === 's1');
    const result = store.getState().restoreRewardSticker('s1');
    expect(result.success).toBe(true);
    const after = store.getState().rewards.pool?.find((s) => s.id === 's1');
    expect(after).toEqual(before);
  });

  it('returns not_found for unknown id', () => {
    const { store } = createTestGameStore({ persist: false });
    const result = store.getState().restoreRewardSticker('does-not-exist');
    expect(result.success).toBe(false);
    expect(result.reason).toBe('not_found');
  });
});
