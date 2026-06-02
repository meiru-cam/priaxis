/**
 * Title & Reward Slice - Titles, reward stickers, reward board
 */

import { produce } from 'immer';
import type { RewardSticker } from '../../types/task';
import type { GameStore, SliceCreator } from '../game-store-types';
import {
    createStickerPlacement,
} from '../game-store-helpers';
import { emitEntityEvent } from '../../lib/telemetry/emit';

export const createTitleRewardSlice: SliceCreator = (set, get) => ({
    redeemRewardSticker: (id: string) => {
        const target = (get().rewards.pool || []).find((item) => item.id === id);
        if (!target) return { success: false, reason: 'not_found' };
        // Idempotent: already redeemed → return success without re-stamping
        if (target.status === 'redeemed') return { success: true };

        const now = new Date().toISOString();
        set((state) => ({
            rewards: {
                ...state.rewards,
                pool: (state.rewards.pool || []).map((item) =>
                    item.id === id
                        ? { ...item, status: 'redeemed' as const, redeemedAt: now }
                        : item
                ),
            },
        }));

        const dwellMs = target.createdAt
            ? Date.now() - new Date(target.createdAt).getTime()
            : undefined;
        emitEntityEvent(
            'user',
            { type: 'reward', id, name: target.rawText },
            'redeemed',
            { provenance: { source: 'user', ...(dwellMs !== undefined ? { dwellMs } : {}) } },
        );

        return { success: true };
    },

    restoreRewardSticker: (id: string) => {
        const target = (get().rewards.pool || []).find((item) => item.id === id);
        if (!target) return { success: false, reason: 'not_found' };
        if (target.status !== 'redeemed') return { success: true };

        set((state) => ({
            rewards: {
                ...state.rewards,
                pool: (state.rewards.pool || []).map((item) =>
                    item.id === id
                        ? { ...item, status: 'available' as const, redeemedAt: undefined }
                        : item
                ),
            },
        }));

        emitEntityEvent(
            'user',
            { type: 'reward', id, name: target.rawText },
            'restored',
        );

        return { success: true };
    },

    deleteRewardSticker: (id: string) => {
        const target = (get().rewards.pool || []).find((item) => item.id === id);
        set((state) => ({
            rewards: { ...state.rewards, pool: (state.rewards.pool || []).filter((item) => item.id !== id) },
        }));
        if (target) {
            emitEntityEvent(
                'user',
                { type: 'reward', id, name: target.rawText },
                'deleted',
                { snapshot: target },
            );
        }
    },

    updateRewardStickerPosition: (id: string, x: number, y: number, zIndex?: number) => {
        set(
            produce((state: GameStore) => {
                const target = (state.rewards.pool || []).find((item) => item.id === id);
                if (!target) return;
                target.x = x;
                target.y = y;
                target.zIndex = zIndex ?? target.zIndex;
            })
        );
    },

    updateRewardStickerData: (id: string, updates: Partial<Pick<RewardSticker, 'rawText' | 'verb' | 'object' | 'quantity' | 'unit' | 'emoji'>>) => {
        set((state) => ({
            rewards: {
                ...state.rewards,
                pool: (state.rewards.pool || []).map((item) =>
                    item.id === id
                        ? {
                            ...item,
                            rawText: updates.rawText ?? item.rawText,
                            verb: updates.verb ?? item.verb,
                            object: updates.object ?? item.object,
                            quantity: updates.quantity ?? item.quantity,
                            unit: updates.unit ?? item.unit,
                            emoji: updates.emoji !== undefined ? updates.emoji : item.emoji,
                        }
                        : item
                ),
            },
        }));
    },

    randomizeRewardBoardLayout: () => {
        set((state) => {
            const occupied: Array<{ x: number; y: number }> = [];
            let nextZ = 1;
            return {
                rewards: {
                    ...state.rewards,
                    pool: (state.rewards.pool || []).map((item) => {
                        if (item.status !== 'available') return item;
                        const placement = createStickerPlacement(occupied);
                        occupied.push({ x: placement.x, y: placement.y });
                        nextZ += 1;
                        return {
                            ...item,
                            x: placement.x,
                            y: placement.y,
                            rotation: placement.rotation,
                            zIndex: nextZ,
                        };
                    }),
                },
            };
        });
    },
});
