import type { AppState } from '../../types/app-state';
import type { RewardSticker } from '../../types/task';
import type { CustomTask } from '../../types/task';
import { isMeaningfulDay } from '../../lib/daily-reward-threshold';
import { parseRewardTexts } from '../../lib/reward-parser';
import { createStickerPlacement } from './rewards';
import { autoMapRewardEmoji } from '../../features/rewards/lib/reward-emoji-map';
import { createPrefixedId } from '../../lib/id';
import { toDateKey } from './date-utils';

const generateRewardId = () => createPrefixedId('reward', 9);
const BACKFILL_DAYS = 14;

function todayYmd(): string {
  return toDateKey(new Date());
}

function ymdToDate(ymd: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function buildStickersForDate(
  date: string,
  state: AppState,
  occupied: Array<{ x: number; y: number }>
): RewardSticker[] {
  const rewardText = state.rewards.dailyText?.trim() || 'drink 1 milk tea';
  const parsed = parseRewardTexts(rewardText);
  if (parsed.length === 0) return [];

  return parsed.map((p) => {
    const placement = createStickerPlacement(occupied);
    occupied.push({ x: placement.x, y: placement.y });
    // Backdate the sticker so the user can tell which day it represents
    // (sourceType="daily" + createdAt is the only signal in the current model).
    const created = ymdToDate(date) ?? new Date();
    created.setHours(12, 0, 0, 0);
    return {
      id: generateRewardId(),
      rawText: p.rawText,
      verb: p.verb,
      object: p.object,
      quantity: p.quantity,
      unit: p.unit,
      emoji: autoMapRewardEmoji(p.object, p.verb),
      sourceType: 'daily' as const,
      status: 'available' as const,
      createdAt: created.toISOString(),
      x: placement.x,
      y: placement.y,
      rotation: placement.rotation,
      zIndex: placement.zIndex,
    };
  });
}

function dayMeaningful(date: string, allCompleted: CustomTask[], state: AppState): boolean {
  const habitCheckins = (state.recurring.habits || []).reduce((sum, h) => {
    const entry = h.completionHistory?.[date];
    return sum + (entry?.count ?? 0);
  }, 0);
  return isMeaningfulDay(
    { date, completedTasks: allCompleted, habitCheckinsToday: habitCheckins },
    state.rewards.dailyThresholds,
  );
}

/**
 * Evaluate today + any missed meaningful days since `lastDailyRewardDate` and
 * return the stickers to mint. Backfills up to BACKFILL_DAYS ago so days where
 * the trigger never fired (e.g. CLI/MCP completions before the bridge wired
 * the trigger) still produce a sticker on next boot.
 *
 * NOTE: pure evaluator — the caller is responsible for atomically pushing the
 * returned stickers and stamping `lastDailyRewardDate` to today.
 */
export function evaluateDailyReward(state: AppState): RewardSticker[] {
  const today = todayYmd();
  if (state.rewards.lastDailyDate === today) return [];

  const todayDate = ymdToDate(today)!;
  const lastDate = state.rewards.lastDailyDate ? ymdToDate(state.rewards.lastDailyDate) : null;
  // Start from the day AFTER the last awarded day (or BACKFILL_DAYS ago, whichever is later).
  const minStart = addDays(todayDate, -BACKFILL_DAYS);
  const startDate = lastDate ? addDays(lastDate, 1) : minStart;
  const effectiveStart = startDate < minStart ? minStart : startDate;

  const allCompleted = [...(state.entities.tasks || []), ...(state.archive.tasks || [])]
    .filter((t) => t.status === 'completed');

  const occupied = (state.rewards.pool || [])
    .filter((s) => s.status === 'available')
    .map((s) => ({ x: s.x, y: s.y }));

  const stickers: RewardSticker[] = [];
  for (let cursor = new Date(effectiveStart); cursor <= todayDate; cursor = addDays(cursor, 1)) {
    const ymd = toDateKey(cursor);
    if (!dayMeaningful(ymd, allCompleted, state)) continue;
    stickers.push(...buildStickersForDate(ymd, state, occupied));
  }

  return stickers;
}
