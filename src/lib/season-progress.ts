import type { Season, MainQuest } from '../types/task';

export function getSeasonProgress(season: Season, quests: MainQuest[]): number {
  const seasonQuests = quests.filter((q) => q.seasonId === season.id);
  if (seasonQuests.length === 0) return 0;
  const total = seasonQuests.reduce((sum, q) => sum + (q.progress || 0), 0);
  return Math.round(total / seasonQuests.length);
}
