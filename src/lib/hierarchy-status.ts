import type { MainQuest, Season, LifecycleStatus } from '../types/task';

function parseLocalDate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(year, month - 1, day);
}

export function isDateInFuture(dateStr?: string, now: Date = new Date()): boolean {
  const date = parseLocalDate(dateStr);
  if (!date) return false;
  const nowDate = new Date(now);
  nowDate.setHours(0, 0, 0, 0);
  date.setHours(0, 0, 0, 0);
  return date > nowDate;
}

export function getEffectiveSeasonStatus(season: Pick<Season, 'status' | 'startDate'>, now: Date = new Date()): LifecycleStatus {
  if (season.status === 'completed' || season.status === 'archived') {
    return season.status;
  }
  if (isDateInFuture(season.startDate, now)) {
    return 'locked';
  }
  if (season.status === 'paused') {
    return 'paused';
  }
  return 'active';
}

export function getEffectiveQuestStatus(
  quest: Pick<MainQuest, 'status' | 'unlockTime' | 'seasonId'>,
  seasons: Season[] = [],
  now: Date = new Date()
): LifecycleStatus {
  if (quest.status === 'completed' || quest.status === 'archived') {
    return quest.status;
  }

  const season = quest.seasonId ? seasons.find((s) => s.id === quest.seasonId) : undefined;
  const parentSeasonStatus = season ? getEffectiveSeasonStatus(season, now) : undefined;
  if (parentSeasonStatus === 'locked') {
    return 'locked';
  }

  if (isDateInFuture(quest.unlockTime, now)) {
    return 'locked';
  }

  if (quest.status === 'paused') {
    return 'paused';
  }

  return 'active';
}

export type QuestLockReason =
  | { kind: 'season'; seasonStartDate: string; seasonId: string }
  | { kind: 'self'; unlockTime: string }
  | null;

export function getQuestLockReason(
  quest: Pick<MainQuest, 'status' | 'unlockTime' | 'seasonId'>,
  seasons: Season[] = [],
  now: Date = new Date()
): QuestLockReason {
  if (getEffectiveQuestStatus(quest, seasons, now) !== 'locked') return null;

  const season = quest.seasonId ? seasons.find((s) => s.id === quest.seasonId) : undefined;
  if (season && getEffectiveSeasonStatus(season, now) === 'locked' && season.startDate) {
    return { kind: 'season', seasonStartDate: season.startDate, seasonId: season.id };
  }
  if (quest.unlockTime) {
    return { kind: 'self', unlockTime: quest.unlockTime };
  }
  return null;
}
