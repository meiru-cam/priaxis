import type { GameData } from '../types/game-data';
import { DEFAULT_CATEGORIES } from '../types/game-data';
import type { CustomTask, Effort } from '../types/task';
import { parseRewardTexts } from '../lib/reward-parser';
import {
  DEFAULT_BELIEF_SYSTEM,
  DEFAULT_LORE_PROFILE,
  normalizeRewardVerb,
  createStickerPlacement,
} from './game-store-helpers';
import { migrateV15ToV16 } from './migrations/v16-strip-game-metaphor';
import { migrateV19ToV20 } from './migrations/v20-personal-skills';
import { migrateV20ToV21 } from './migrations/v21-strip-dead-state';
import { migrateV21ToV22 } from './migrations/v22-merge-recurring-into-habits';
import { migrateV22ToV23 } from './migrations/v23-strip';
import { migrateV23ToV24 } from './migrations/v23b-reshape';

export function migrateGameState(persistedState: unknown, version: number): Partial<GameData> {
  const state = (persistedState || {}) as Partial<GameData> & { coins?: number };
  // money/financialRecords removed in Tasks 5+6 — strip any legacy fields on load
  if (state && (state as { resources?: { money?: unknown } }).resources) {
    delete (state as { resources: { money?: unknown } }).resources.money;
  }
  delete (state as { financialRecords?: unknown }).financialRecords;
  delete (state as { rewardPricing?: unknown }).rewardPricing;
  if (state && state.coins !== undefined) {
    delete state.coins;
  }
  if (state && typeof (state as { dailyRewardText?: unknown }).dailyRewardText !== 'string') {
    (state as { dailyRewardText?: string }).dailyRewardText = 'drink 1 milk tea';
  }
  // v17: seed Season.values from legacy single-string category. Multi-value badges (2026-05-05).
  if (version < 17) {
    const seedSeasonValues = (s: any) => {
      if (!s) return;
      if (Array.isArray(s.values) && s.values.length > 0) return;
      s.values = s.category ? [s.category] : [];
    };
    if (Array.isArray((state as any).activeSeasons)) {
      (state as any).activeSeasons.forEach(seedSeasonValues);
    }
    if (Array.isArray((state as any).seasonHistory)) {
      (state as any).seasonHistory.forEach(seedSeasonValues);
    }
    if ((state as any).currentSeason) {
      seedSeasonValues((state as any).currentSeason);
    }
  }
  // v18: rename 'explore' → 'curiosity' in categories array + season values; add 'adventure' default category.
  if (version < 18) {
    const renameValue = (v: string) => (v === 'explore' ? 'curiosity' : v);
    const migrateSeason = (s: any) => {
      if (!s) return;
      if (s.category === 'explore') s.category = 'curiosity';
      if (Array.isArray(s.values)) {
        s.values = s.values.map(renameValue);
      }
    };
    if (Array.isArray((state as any).activeSeasons)) {
      (state as any).activeSeasons.forEach(migrateSeason);
    }
    if (Array.isArray((state as any).seasonHistory)) {
      (state as any).seasonHistory.forEach(migrateSeason);
    }
    if ((state as any).currentSeason) {
      migrateSeason((state as any).currentSeason);
    }
    if (Array.isArray((state as any).categories)) {
      const cats = (state as any).categories as Array<{ id: string; name?: string; nameEn?: string; icon?: string; color?: string }>;
      const exploreIdx = cats.findIndex((c) => c.id === 'explore');
      if (exploreIdx >= 0) {
        cats[exploreIdx] = { ...cats[exploreIdx], id: 'curiosity', name: '🔭 Curiosity', nameEn: 'Curiosity', icon: '🔭' };
      }
      if (!cats.some((c) => c.id === 'adventure')) {
        cats.push({ id: 'adventure', name: '🗺️ Adventure', nameEn: 'Adventure', icon: '🗺️', color: '' });
      }
    }
  }
  // v19: drop the Chapter layer from persisted state. Phase 5b of season-flatten:
  // Season.chapters[], MainQuest.linkedChapterId, MainQuest.chapterContribution,
  // CustomTask.linkedChapterId, RecurringTask.linkedChapterId all go.
  if (version < 19) {
    const stripSeasonChapters = (s: any) => {
      if (!s) return;
      delete s.chapters;
    };
    if (Array.isArray((state as any).activeSeasons)) {
      (state as any).activeSeasons.forEach(stripSeasonChapters);
    }
    if (Array.isArray((state as any).seasonHistory)) {
      (state as any).seasonHistory.forEach(stripSeasonChapters);
    }
    if ((state as any).currentSeason) {
      stripSeasonChapters((state as any).currentSeason);
    }
    const stripChapterFields = (q: any) => {
      if (!q) return;
      delete q.linkedChapterId;
      delete q.chapterContribution;
    };
    if (Array.isArray((state as any).mainQuests)) {
      (state as any).mainQuests.forEach(stripChapterFields);
    }
    if (Array.isArray((state as any).archivedMainQuests)) {
      (state as any).archivedMainQuests.forEach(stripChapterFields);
    }
    const stripTaskChapter = (t: any) => {
      if (!t) return;
      delete t.linkedChapterId;
      if (t.linkType === 'chapter') t.linkType = 'season';
    };
    if (Array.isArray((state as any).customTasks)) {
      (state as any).customTasks.forEach(stripTaskChapter);
    }
    if (Array.isArray((state as any).archivedTasks)) {
      (state as any).archivedTasks.forEach(stripTaskChapter);
    }
    if (Array.isArray((state as any).recurringTasks)) {
      (state as any).recurringTasks.forEach((r: any) => {
        if (r) delete r.linkedChapterId;
      });
    }
  }
  // v20: introduce personalSkills slice; preserve legacy state.skills untouched.
  if (version < 20) {
    migrateV19ToV20(state as Parameters<typeof migrateV19ToV20>[0]);
  }
  // v21: strip dead persisted fields (worldState, dailyTasks/dailyCareCompleted,
  // rewardActionLogs). Must run AFTER any v16 defaults that might re-introduce
  // them — but we no longer fill worldState on pre-v16 blobs either.
  if (version < 21) {
    const stripped = migrateV20ToV21(state);
    for (const key of Object.keys(state as Record<string, unknown>)) {
      if (!(key in stripped)) delete (state as Record<string, unknown>)[key];
    }
  }
  // v22: merge RecurringTask → Habit. Drops recurringTasks array, converts each
  // entry to a habit, strips habit.category + habit.estimatedDuration, and
  // strips customTask.sourceRecurringTaskId / generatedForDate.
  if (version < 22) {
    const merged = migrateV21ToV22(state);
    for (const key of Object.keys(state as Record<string, unknown>)) {
      if (!(key in merged)) delete (state as Record<string, unknown>)[key];
    }
    Object.assign(state, merged);
  }
  // v23 (v23a strip): remove dead/RPG/title/weekly/resource fields. Pure prune.
  if (version < 23) {
    const stripped = migrateV22ToV23(state);
    for (const key of Object.keys(state as Record<string, unknown>)) {
      if (!(key in stripped)) delete (state as Record<string, unknown>)[key];
    }
  }
  // Game-metaphor defaults: only fill on pre-v16 blobs, since v16 strips them.
  // Skipping these on v16+ keeps the strip from being undone.
  if (version < 16) {
    if (state && !state.loreProfile) {
      state.loreProfile = DEFAULT_LORE_PROFILE;
    }
  }
  if (state && !state.beliefSystem) {
    state.beliefSystem = DEFAULT_BELIEF_SYSTEM;
  }
  if (state && !Array.isArray(state.restartWindows)) {
    state.restartWindows = [
      { id: 'restart_jan_1', monthDay: '01-01', label: 'New Year Restart', enabled: true },
      { id: 'restart_jun_18', monthDay: '06-18', label: 'Mid-Year Restart', enabled: true },
    ];
  }
  if (state && !Array.isArray(state.restartExecutionLog)) {
    state.restartExecutionLog = [];
  }
  if (state && !Array.isArray(state.seasonArchivePacks)) {
    state.seasonArchivePacks = [];
  }
  if (state && !Array.isArray(state.seasonLineage)) {
    state.seasonLineage = [];
  }
  if (state && Array.isArray(state.categories)) {
    const defaultEnglishNameById: Record<string, string> = {
      work: 'Work',
      study: 'Study',
      life: 'Life',
      health: 'Health',
      hobby: 'Hobby',
      finance: 'Finance',
    };
    const chineseToEnglish: Record<string, string> = {
      '工作': 'Work', '专业': 'Career', '职业': 'Career',
      '学习': 'Study', '教育': 'Education',
      '生活': 'Life', '日常': 'Daily',
      '健康': 'Health', '运动': 'Exercise', '锻炼': 'Exercise',
      '兴趣': 'Hobby', '爱好': 'Hobby',
      '理财': 'Finance', '财务': 'Finance', '财富': 'Finance',
      '社交': 'Social', '人际': 'Social',
    };
    state.categories = state.categories.map((cat) => ({
      ...cat,
      nameEn: cat.nameEn || defaultEnglishNameById[cat.id] || chineseToEnglish[cat.name] || undefined,
    }));
  }
  if (state && typeof state.dailyCompletionSnapshots !== 'object') {
    state.dailyCompletionSnapshots = {};
  }
  if (state && !Array.isArray(state.rewardPool)) {
    state.rewardPool = [];
  }
  if (state && Array.isArray(state.rewardPool)) {
    // v2 migration: reshuffle all stickers for a natural board layout.
    if (version < 2) {
      const occupied: Array<{ x: number; y: number }> = [];
      state.rewardPool = state.rewardPool.map((item) => {
        const placement = createStickerPlacement(occupied);
        occupied.push({ x: placement.x, y: placement.y });
        return {
          ...item,
          x: placement.x,
          y: placement.y,
          rotation: placement.rotation,
          zIndex: item.zIndex ?? placement.zIndex,
        };
      });
    } else {
      state.rewardPool = state.rewardPool.map((item) => {
        if (
          typeof item.x === 'number' &&
          typeof item.y === 'number' &&
          typeof item.rotation === 'number' &&
          typeof item.zIndex === 'number'
        ) {
          return item;
        }
        const placement = createStickerPlacement();
        return {
          ...item,
          x: placement.x,
          y: placement.y,
          rotation: placement.rotation,
          zIndex: placement.zIndex,
        };
      });
    }
    if (version < 10) {
      state.rewardPool = state.rewardPool.map((item) => {
        const normalizedVerb = normalizeRewardVerb(item);
        return {
          ...item,
          verb: normalizedVerb,
        };
      });
    }
  }
  // v13: Rename categories 6→4: work→career, study→explore, life/health/hobby→connect, finance stays
  if (version < 13) {
    const categoryMap: Record<string, string> = {
      work: 'career',
      career: 'career',
      study: 'explore',
      learning: 'explore',
      explore: 'explore',
      life: 'connect',
      health: 'connect',
      hobby: 'connect',
      social: 'connect',
      connect: 'connect',
      finance: 'finance',
    };
    const remapCategory = (cat: string | undefined) => (cat && categoryMap[cat]) || cat || 'career';
    const remapSeasons = (seasons: Array<{ category?: string }> | undefined) => {
      if (!Array.isArray(seasons)) return;
      for (const s of seasons) {
        s.category = remapCategory(s.category);
      }
    };
    remapSeasons(state.activeSeasons as Array<{ category?: string }> | undefined);
    remapSeasons(state.seasonHistory as Array<{ category?: string }> | undefined);
    // currentSeason was stripped at v23a; legacy pre-v13 blobs may still carry it.
    const legacyCurrentSeason = (state as { currentSeason?: { category?: string } }).currentSeason;
    if (legacyCurrentSeason && typeof legacyCurrentSeason.category === 'string') {
      legacyCurrentSeason.category = remapCategory(legacyCurrentSeason.category);
    }
    state.categories = [...DEFAULT_CATEGORIES];
  }

  if (version === 0) {
    // Migration from v0 to v1: Map old effort types to new ones
    const current = state as GameData;

    const mapEffort = (effort: string): string => {
      if (effort === 'tiny') return 'quick';
      if (effort === 'moderate') return 'medium';
      if (effort === 'massive') return 'long';
      if (effort === 'light') return 'quick';
      if (effort === 'heavy') return 'long';
      if (['quick', 'medium', 'long'].includes(effort)) return effort;
      return 'medium'; // Default fallback
    };

    if (current.customTasks) {
      current.customTasks = current.customTasks.map(t => ({
        ...t,
        effort: mapEffort(t.effort as string) as CustomTask['effort']
      }));
    }

    if (Array.isArray((current as any).recurringTasks)) {
      (current as any).recurringTasks = (current as any).recurringTasks.map((t: any) => ({
        ...t,
        effort: mapEffort(t.effort as string),
      }));
    }
  }

  // v14: Simplify importance (3-level string → boolean `important`) + effort rename (light→quick, heavy→long)
  if (version < 14) {
    const migrateImportance = (val: unknown): boolean => val === 'high';
    const migrateEffort = (val: string): Effort => {
      if (val === 'light' || val === 'tiny') return 'quick';
      if (val === 'heavy' || val === 'massive') return 'long';
      if (val === 'quick' || val === 'long') return val;
      return 'medium';
    };

    const migrateEntity = (entity: any) => {
      if (!entity) return entity;
      if ('importance' in entity) {
        entity.important = migrateImportance(entity.importance);
        delete entity.importance;
      }
      if ('effort' in entity) {
        entity.effort = migrateEffort(entity.effort);
      }
      return entity;
    };

    if (Array.isArray(state.customTasks)) {
      state.customTasks = state.customTasks.map(migrateEntity);
    }
    if (Array.isArray((state as any).archivedTasks)) {
      (state as any).archivedTasks = (state as any).archivedTasks.map(migrateEntity);
    }
    if (Array.isArray(state.mainQuests)) {
      state.mainQuests = state.mainQuests.map(migrateEntity);
    }
    if (Array.isArray((state as any).recurringTasks)) {
      (state as any).recurringTasks = (state as any).recurringTasks.map(migrateEntity);
    }
    if (Array.isArray((state as any).weeklyGoals)) {
      (state as any).weeklyGoals = (state as any).weeklyGoals.map(migrateEntity);
    }
    const migrateSeasons = (seasons: any[] | undefined) => {
      if (!Array.isArray(seasons)) return;
      for (const season of seasons) {
        migrateEntity(season);
        if (Array.isArray(season.chapters)) {
          season.chapters.forEach(migrateEntity);
        }
      }
    };
    migrateSeasons(state.activeSeasons as any);
    migrateSeasons(state.seasonHistory as any);
  }

  // v15: flat `seasonId` on every chapter + consolidate sticker source fields.
  if (version < 15) {
    const backfillChapterSeasonId = (seasons: any[] | undefined) => {
      if (!Array.isArray(seasons)) return;
      for (const season of seasons) {
        if (!Array.isArray(season?.chapters)) continue;
        season.chapters = season.chapters.map((ch: any) =>
          ch && typeof ch === 'object' && !ch.seasonId
            ? { ...ch, seasonId: season.id }
            : ch,
        );
      }
    };
    backfillChapterSeasonId(state.activeSeasons as any);
    backfillChapterSeasonId(state.seasonHistory as any);

    if (Array.isArray((state as any).rewardPool)) {
      (state as any).rewardPool = (state as any).rewardPool.map((sticker: any) => {
        if (!sticker || typeof sticker !== 'object') return sticker;
        const {
          sourceTaskId,
          sourceChapterId,
          sourceSeasonId,
          ...rest
        } = sticker as {
          sourceTaskId?: string;
          sourceChapterId?: string;
          sourceSeasonId?: string;
        } & Record<string, unknown>;
        const resolvedSourceId =
          sticker.sourceId
          ?? (sticker.sourceType === 'chapter' ? sourceChapterId : undefined)
          ?? (sticker.sourceType === 'season' ? sourceSeasonId : undefined)
          ?? ((sticker.sourceType === 'task' || sticker.sourceType === 'quest') ? sourceTaskId : undefined)
          // Legacy stickers without a sourceType — infer from whichever field was set.
          ?? sourceTaskId ?? sourceChapterId ?? sourceSeasonId;
        const resolvedSourceType = sticker.sourceType
          ?? (sourceChapterId ? 'chapter' : undefined)
          ?? (sourceSeasonId ? 'season' : undefined)
          ?? (sourceTaskId ? 'task' : undefined);
        return {
          ...rest,
          sourceId: resolvedSourceId,
          sourceType: resolvedSourceType,
        };
      });
    }
  }

  // v16: strip the game-metaphor layer (skills/XP/level/titles/worldState/
  // loreProfile/orchestrationLog/etc). Reality-model pivot, 2026-04-25.
  let result: Partial<GameData> = state;
  if (version < 16) {
    result = migrateV15ToV16(result) as Partial<GameData>;
  }

  const flatResult = migrateMotivationToReward(result);

  // v24 (v23b reshape): flat GameData → nested AppState. Runs LAST, after every
  // flat-shape migration block above has finished, so it always sees the fully
  // upgraded flat blob. Older blobs (version < 16) trigger the v16 strip + the
  // v13/14/15 blocks earlier in this function — all of which read/write flat
  // fields — so the reshape MUST run here, not inline after the v23 block.
  if (version < 24) {
    const rebuilt = migrateV23ToV24(flatResult);
    for (const key of Object.keys(flatResult as Record<string, unknown>)) {
      if (!(key in rebuilt)) delete (flatResult as Record<string, unknown>)[key];
    }
    Object.assign(flatResult, rebuilt);
  }

  return flatResult;
}

/**
 * One-shot migration: move parseable `motivation` values into the new `reward` field.
 * - If `motivation` parses as at least one reward item with a known verb (not 'other')
 *   AND `reward` is not already set, move it.
 * - If the value is prose that does not parse to a known verb, leave it in `motivation`.
 * - Idempotent: entities whose `reward` is already set are skipped.
 */
export function migrateMotivationToReward(state: any): any {
  if (!state) return state;
  const next = { ...state };

  const tryMigrate = <T extends { motivation?: string; reward?: string }>(entity: T): T => {
    if (!entity) return entity;
    if (entity.reward) return entity;
    const m = (entity.motivation || '').trim();
    if (!m) return entity;
    const parsed = parseRewardTexts(m);
    if (parsed.length === 0 || parsed.every((p) => p.verb === 'other')) return entity;
    return { ...entity, reward: m, motivation: undefined };
  };

  if (Array.isArray(next.customTasks)) {
    next.customTasks = next.customTasks.map(tryMigrate);
  }
  if (Array.isArray(next.archivedTasks)) {
    next.archivedTasks = next.archivedTasks.map(tryMigrate);
  }
  if (Array.isArray(next.mainQuests)) {
    next.mainQuests = next.mainQuests.map(tryMigrate);
  }
  if (Array.isArray(next.activeSeasons)) {
    next.activeSeasons = next.activeSeasons.map((season: any) => {
      const migratedSeason = tryMigrate(season);
      if (Array.isArray(migratedSeason.chapters)) {
        migratedSeason.chapters = migratedSeason.chapters.map(tryMigrate);
      }
      return migratedSeason;
    });
  }
  if (Array.isArray(next.seasonHistory)) {
    next.seasonHistory = next.seasonHistory.map((season: any) => {
      const migratedSeason = tryMigrate(season);
      if (Array.isArray(migratedSeason.chapters)) {
        migratedSeason.chapters = migratedSeason.chapters.map(tryMigrate);
      }
      return migratedSeason;
    });
  }

  return next;
}
