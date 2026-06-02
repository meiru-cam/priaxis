import { describe, it, expect } from 'vitest';
import { migrateGameState } from '../stores/migrate-game-state';

// The v15 migration consolidates per-type legacy sticker source IDs
// (sourceTaskId / sourceChapterId / sourceSeasonId) into the discriminated
// `sourceId` + `sourceType` pair, then strips the legacy fields.

const makeSticker = (overrides: Record<string, unknown>) => ({
    id: 'reward-1',
    rawText: 'drink 1 coffee',
    verb: 'drink',
    object: 'coffee',
    quantity: 1,
    status: 'available',
    createdAt: '2026-04-15T00:00:00Z',
    x: 0,
    y: 0,
    rotation: 0,
    zIndex: 1,
    ...overrides,
});

const runV15 = (rewardPool: unknown[]) => {
    const input = { rewardPool } as unknown;
    // migrateGameState now ends in the v24 nested shape — rewardPool lands under rewards.pool.
    const result = migrateGameState(input, 14) as unknown as { rewards: { pool: Array<Record<string, unknown>> } };
    return result.rewards.pool[0];
};

describe('v15 migration — RewardSticker source consolidation', () => {
    it('backfills sourceId from sourceTaskId when sourceType is "task"', () => {
        const out = runV15([makeSticker({ sourceType: 'task', sourceTaskId: 'task-abc' })]);
        expect(out.sourceId).toBe('task-abc');
        expect(out.sourceType).toBe('task');
    });

    it('backfills sourceId from sourceTaskId when sourceType is "quest" (legacy overload)', () => {
        const out = runV15([makeSticker({ sourceType: 'quest', sourceTaskId: 'quest-xyz' })]);
        expect(out.sourceId).toBe('quest-xyz');
        expect(out.sourceType).toBe('quest');
    });

    it('backfills sourceId from sourceChapterId when sourceType is "chapter"', () => {
        const out = runV15([makeSticker({ sourceType: 'chapter', sourceChapterId: 'ch-123' })]);
        expect(out.sourceId).toBe('ch-123');
        expect(out.sourceType).toBe('chapter');
    });

    it('backfills sourceId from sourceSeasonId when sourceType is "season"', () => {
        const out = runV15([makeSticker({ sourceType: 'season', sourceSeasonId: 'season-2026' })]);
        expect(out.sourceId).toBe('season-2026');
        expect(out.sourceType).toBe('season');
    });

    it('infers sourceType from whichever legacy field is set when sourceType is missing', () => {
        const out = runV15([makeSticker({ sourceChapterId: 'ch-xyz' })]);
        expect(out.sourceId).toBe('ch-xyz');
        expect(out.sourceType).toBe('chapter');
    });

    it('leaves sourceId undefined for daily stickers (no source entity)', () => {
        const out = runV15([makeSticker({ sourceType: 'daily' })]);
        expect(out.sourceId).toBeUndefined();
        expect(out.sourceType).toBe('daily');
    });

    it('preserves an explicit sourceId rather than re-deriving', () => {
        const out = runV15([makeSticker({
            sourceType: 'task',
            sourceId: 'explicit-id',
            sourceTaskId: 'legacy-id',
        })]);
        expect(out.sourceId).toBe('explicit-id');
    });

    it('strips legacy source fields after migration', () => {
        const out = runV15([makeSticker({ sourceType: 'task', sourceTaskId: 'task-abc' })]);
        expect(out.sourceTaskId).toBeUndefined();
        expect(out.sourceChapterId).toBeUndefined();
        expect(out.sourceSeasonId).toBeUndefined();
    });
});
