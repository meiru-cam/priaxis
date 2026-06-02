/**
 * Season Slice - Season, chapter, restart, archive, lineage actions
 */

import type { Season, RewardSticker } from '../../types/task';
import type { GameData } from '../../types/game-data';
import type { SliceCreator } from '../game-store-types';
import { createPrefixedId } from '../../lib/id';
import {
    resolveSeasonStatus,
    createStickerPlacement,
} from '../game-store-helpers';
import { parseRewardTexts } from '../../lib/reward-parser';
import { autoMapRewardEmoji } from '../../features/rewards/lib/reward-emoji-map';
import { usePlannerStore } from '../planner-store';
import { emitEntityEvent } from '../../lib/telemetry/emit';
import { computeDiff } from '../../lib/telemetry/diff';

const SEASON_TRACKED = ['name', 'description', 'category', 'status', 'startDate', 'endDate', 'reward'] as const;

const generateId = (prefix: string) => createPrefixedId(prefix, 9);
const generateRewardId = () => createPrefixedId('reward', 9);

export const createSeasonSlice: SliceCreator = (set, get) => ({
    addSeason: (seasonData: Omit<Season, 'id' | 'createdAt'>) => {
        const id = generateId('season');
        // Phase 1 invariant: every season has a non-empty `values` array.
        // Caller must pass `values` (canonical) OR `category` (legacy). If both
        // are missing, warn and fall back to ['career'] so we never persist a
        // broken season — but make the bug visible rather than silently masked.
        let values: string[];
        if (Array.isArray(seasonData.values) && seasonData.values.length > 0) {
            values = seasonData.values;
        } else if (seasonData.category) {
            values = [seasonData.category];
        } else {
            console.warn('[addSeason] no values or category provided; defaulting to ["career"]', seasonData);
            values = ['career'];
        }
        const newSeason: Season = {
            ...seasonData,
            id,
            createdAt: new Date().toISOString(),
            values,
            category: values[0],  // keep legacy field in sync (back-compat through Phase 5b)
            status: resolveSeasonStatus(
                seasonData.status ?? 'active',
                seasonData.startDate,
                seasonData.status
            ),
        };

        set((state) => ({
            entities: { ...state.entities, seasons: [newSeason, ...state.entities.seasons] },
        }));

        get().createEvent({
            type: 'season.created',
            entity: { type: 'season', id, name: newSeason.name },
        });
        emitEntityEvent('user', { type: 'season', id, name: newSeason.name }, 'created');
        usePlannerStore.getState().addEvent(
            'season.created',
            { type: 'season', id, name: newSeason.name },
            {
                category: newSeason.category,
                startDate: newSeason.startDate,
                endDate: newSeason.endDate,
            },
            { source: 'user', importance: 'medium' }
        );

        return id;
    },

    updateSeason: (id: string, updates: Partial<Season>) => {
        const prevSeason = get().entities.seasons.find((s) => s.id === id);
        let normalizedUpdates: Partial<Season> = updates;
        // Phase 1 invariant: `values` must always be a non-empty array. Keep `values` and
        // `category` in sync so consumers reading either field see the same source of truth.
        if (updates.values !== undefined) {
            if (Array.isArray(updates.values) && updates.values.length > 0) {
                normalizedUpdates = { ...normalizedUpdates, category: updates.values[0] };
            } else {
                // Invalid patch: strip `values` so the merge below doesn't corrupt season state.
                const { values: _ignored, ...rest } = normalizedUpdates;
                normalizedUpdates = rest as Partial<Season>;
            }
        } else if (updates.category !== undefined) {
            // Category-only patch (e.g. wizard category change) must propagate to `values`,
            // since SeasonCard / SeasonGrid / season-emoji read `values[0]`.
            normalizedUpdates = { ...normalizedUpdates, values: [updates.category] };
        }
        set((state) => ({
            entities: {
                ...state.entities,
                seasons: state.entities.seasons.map((season) =>
                    season.id === id
                        ? (() => {
                            const merged = { ...season, ...normalizedUpdates };
                            return {
                                ...merged,
                                status: resolveSeasonStatus(
                                    season.status,
                                    merged.startDate,
                                    updates.status
                                ),
                            };
                        })()
                        : season
                ),
            },
        }));
        const nextSeason = get().entities.seasons.find((s) => s.id === id);
        if (prevSeason && nextSeason && prevSeason.status !== 'completed' && nextSeason.status === 'completed') {
            get().fireSeasonCompletionEffects(id);
            emitEntityEvent('user', { type: 'season', id, name: nextSeason.name }, 'completed');
        }
        if (prevSeason) {
            const diff = computeDiff(prevSeason as unknown as Record<string, unknown>, normalizedUpdates as Record<string, unknown>, SEASON_TRACKED);
            if (diff !== undefined) {
                emitEntityEvent('user', { type: 'season', id, name: nextSeason?.name || prevSeason.name }, 'updated', { diff });
            }
        }
        usePlannerStore.getState().addEvent(
            'season.updated',
            { type: 'season', id, name: nextSeason?.name || prevSeason?.name || id },
            { updatedFields: Object.keys(updates), status: nextSeason?.status },
            { source: 'user', importance: 'low' }
        );
    },

    deleteSeason: (id: string) => {
        const state0 = get();
        // Season may live in activeSeasons (active/locked/archived) or in
        // seasonHistory (older "closed" records). Look in both so historical
        // entries — including test/scratch seasons stuck there — can be deleted.
        const season =
            state0.entities.seasons.find((s) => s.id === id) ||
            state0.archive.seasons.find((s) => s.id === id);
        const seasonName = season?.name || id;
        set((state) => ({
            entities: {
                ...state.entities,
                seasons: state.entities.seasons.filter((s) => s.id !== id),
                // Unlink — don't cascade-delete — quests + tasks.
                quests: state.entities.quests.map((q) =>
                    q.seasonId === id ? { ...q, seasonId: undefined } : q
                ),
                tasks: state.entities.tasks.map((t) => ({
                    ...t,
                    seasonId: t.seasonId === id ? undefined : t.seasonId,
                    linkedSeasonId: t.linkedSeasonId === id ? undefined : t.linkedSeasonId,
                })),
            },
            archive: {
                ...state.archive,
                seasons: state.archive.seasons.filter((s) => s.id !== id),
                quests: state.archive.quests.map((q) =>
                    q.seasonId === id ? { ...q, seasonId: undefined } : q
                ),
                tasks: state.archive.tasks.map((t) => ({
                    ...t,
                    seasonId: t.seasonId === id ? undefined : t.seasonId,
                    linkedSeasonId: t.linkedSeasonId === id ? undefined : t.linkedSeasonId,
                })),
                habits: state.archive.habits.map((h) =>
                    h.seasonId === id ? { ...h, seasonId: undefined } : h
                ),
            },
            recurring: {
                ...state.recurring,
                habits: state.recurring.habits.map((h) =>
                    h.seasonId === id ? { ...h, seasonId: undefined } : h
                ),
            },
            seasonRestart: {
                ...state.seasonRestart,
                archivePacks: state.seasonRestart.archivePacks.filter(
                    (p) => p.sourceSeasonId !== id && p.successorSeasonId !== id
                ),
                lineage: state.seasonRestart.lineage.filter(
                    (l) => l.fromSeasonId !== id && l.toSeasonId !== id
                ),
            },
        }));
        if (season) {
            emitEntityEvent('user', { type: 'season', id, name: seasonName }, 'deleted', { snapshot: season });
        } else {
            emitEntityEvent('user', { type: 'season', id, name: seasonName }, 'deleted');
        }
    },

    // Fires title unlock + reward sticker + XP for a completed season.
    // Called from updateSeason on active→completed transition, and from the bridge
    // patch listener when a CLI/MCP completion arrives without going through updateSeason.
    fireSeasonCompletionEffects: (seasonId: string) => {
        const season = get().entities.seasons.find((s) => s.id === seasonId);
        if (!season) return;

        const now = new Date().toISOString();
        const seasonRewardText = season.reward?.trim();
        if (seasonRewardText) {
            const parsed = parseRewardTexts(seasonRewardText);
            if (parsed.length > 0) {
                const occupiedPositions = (get().rewards.pool || [])
                    .filter((s) => s.status === 'available')
                    .map((s) => ({ x: s.x, y: s.y }));
                const stickers: RewardSticker[] = parsed.map((p) => {
                    const placement = createStickerPlacement(occupiedPositions);
                    occupiedPositions.push({ x: placement.x, y: placement.y });
                    return {
                        id: generateRewardId(),
                        rawText: p.rawText,
                        verb: p.verb,
                        object: p.object,
                        quantity: p.quantity,
                        unit: p.unit,
                        emoji: autoMapRewardEmoji(p.object, p.verb),
                        sourceId: season.id,
                        sourceType: 'season',
                        status: 'available',
                        createdAt: now,
                        x: placement.x,
                        y: placement.y,
                        rotation: placement.rotation,
                        zIndex: placement.zIndex,
                    };
                });
                set((state) => ({ rewards: { ...state.rewards, pool: [...stickers, ...(state.rewards.pool || [])] } }));
                for (const sticker of stickers) {
                    emitEntityEvent(
                        'user',
                        { type: 'reward', id: sticker.id, name: sticker.rawText },
                        'created',
                        { provenance: { source: 'season', entityId: season.id, aiSuggested: false } },
                    );
                }
            }
        }
    },

    setRestartWindows: (windows: GameData['restartWindows']) => {
        set((state) => ({ seasonRestart: { ...state.seasonRestart, windows } }));
    },

    addRestartExecutionLog: (entry: Omit<GameData['restartExecutionLog'][number], 'id'>) => {
        set((state) => ({
            seasonRestart: {
                ...state.seasonRestart,
                log: [
                    {
                        ...entry,
                        id: generateId('restart_exec'),
                    },
                    ...state.seasonRestart.log,
                ].slice(0, 100),
            },
        }));
    },

    addSeasonArchivePack: (packData: Omit<GameData['seasonArchivePacks'][number], 'id' | 'archivedAt'>) => {
        const id = generateId('season_pack');
        set((state) => ({
            seasonRestart: {
                ...state.seasonRestart,
                archivePacks: [
                    {
                        ...packData,
                        id,
                        archivedAt: new Date().toISOString(),
                    },
                    ...state.seasonRestart.archivePacks,
                ],
            },
        }));
        return id;
    },

    addSeasonLineage: (lineageData: Omit<GameData['seasonLineage'][number], 'id' | 'createdAt'>) => {
        const id = generateId('season_lineage');
        set((state) => ({
            seasonRestart: {
                ...state.seasonRestart,
                lineage: [
                    {
                        ...lineageData,
                        id,
                        createdAt: new Date().toISOString(),
                    },
                    ...state.seasonRestart.lineage,
                ],
            },
        }));
        return id;
    },
});
