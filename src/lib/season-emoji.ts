import type { Season } from '../types/task';

export const DEFAULT_VALUE_EMOJI: Record<string, string> = {
  career: '🚀',
  curiosity: '🔭',
  connect: '🤝',
  finance: '💰',
  adventure: '🗺️',
};

export function getSeasonEmoji(season: Season): string {
  const trimmed = season.emoji?.trim();
  if (trimmed) return trimmed;
  return DEFAULT_VALUE_EMOJI[season.values[0]] ?? '📜';
}
