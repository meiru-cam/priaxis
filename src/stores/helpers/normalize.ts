import type { AppState } from '../../types/app-state';
import type { RewardSticker } from '../../types/task';
import {
    DEFAULT_BELIEF_SYSTEM,
    DEFAULT_PERSONAL_SKILLS,
    DEFAULT_LORE_PROFILE,
} from './defaults';
import { normalizeRewardVerb } from './rewards';
import { DEFAULT_DAILY_THRESHOLDS } from '../../lib/daily-reward-threshold';

const DEFAULT_RESTART_WINDOWS: AppState['seasonRestart']['windows'] = [
    { id: 'restart_jan_1', monthDay: '01-01', label: 'New Year Restart', enabled: true },
    { id: 'restart_jun_18', monthDay: '06-18', label: 'Mid-Year Restart', enabled: true },
];

// v23b: operates on the nested AppState shape. `incoming` is a (possibly partial)
// nested blob — the same shape exportData() emits — merged onto current state
// cluster-by-cluster.
export function normalizeStoreData(state: AppState, incoming: Partial<AppState>): AppState {
    const entities = { ...state.entities, ...(incoming.entities ?? {}) };
    const archive = { ...state.archive, ...(incoming.archive ?? {}) };
    const recurring = { ...state.recurring, ...(incoming.recurring ?? {}) };
    const execution = { ...state.execution, ...(incoming.execution ?? {}) };
    const system = { ...state.system, ...(incoming.system ?? {}) };

    const incomingRewards = incoming.rewards;
    const normalizedRewardPool = (incomingRewards?.pool || state.rewards.pool || []).map((item) => {
        // Strip legacy fields on persist: `direction` (earn/spend toggle, removed)
        // and per-type source IDs (`sourceTaskId`, `sourceChapterId`, `sourceSeasonId`
        // — consolidated into `sourceId` at persist v15).
        const {
            direction: _direction,
            sourceTaskId: _sourceTaskId,
            sourceChapterId: _sourceChapterId,
            sourceSeasonId: _sourceSeasonId,
            ...rest
        } = item as RewardSticker & {
            direction?: unknown;
            sourceTaskId?: string;
            sourceChapterId?: string;
            sourceSeasonId?: string;
        };
        return {
            ...rest,
            verb: normalizeRewardVerb(item),
            sourceType: item.sourceType,
            sourceId: item.sourceId,
            redeemedAt: item.redeemedAt,
        };
    });

    const incomingProfile = incoming.profile;
    const incomingRestart = incoming.seasonRestart;

    return {
        entities,
        archive,
        recurring,
        execution: {
            ...execution,
            events: incoming.execution?.events ?? state.execution.events ?? [],
            dailySnapshots: incoming.execution?.dailySnapshots || state.execution.dailySnapshots || {},
        },
        system,
        rewards: {
            pool: normalizedRewardPool,
            dailyText: incomingRewards?.dailyText ?? state.rewards.dailyText ?? 'drink 1 milk tea',
            lastDailyDate: incomingRewards?.lastDailyDate ?? state.rewards.lastDailyDate,
            dailyThresholds: incomingRewards?.dailyThresholds ?? state.rewards.dailyThresholds ?? DEFAULT_DAILY_THRESHOLDS,
        },
        profile: {
            skills: incomingProfile?.skills || state.profile.skills || DEFAULT_PERSONAL_SKILLS,
            beliefs: incomingProfile?.beliefs || state.profile.beliefs || DEFAULT_BELIEF_SYSTEM,
            lore: incomingProfile?.lore || state.profile.lore || DEFAULT_LORE_PROFILE,
        },
        seasonRestart: {
            windows: incomingRestart?.windows || state.seasonRestart.windows || DEFAULT_RESTART_WINDOWS,
            log: incomingRestart?.log || state.seasonRestart.log || [],
            archivePacks: incomingRestart?.archivePacks || state.seasonRestart.archivePacks || [],
            lineage: incomingRestart?.lineage || state.seasonRestart.lineage || [],
        },
    };
}
