import type { MainQuest, Season } from '../../../types/task';

// Stable empty references to avoid re-render churn when the store returns
// undefined / fresh empty arrays for `activeSeasons` / `mainQuests`.
export const EMPTY_SEASONS: Season[] = [];
export const EMPTY_QUESTS: MainQuest[] = [];

// Maps a lowercased category key to the brand colour used for the
// inline `CategoryBadge` pill.
export const CATEGORY_COLOR: Record<string, string> = {
  career: '#ea580c',
  curiosity: '#7c3aed',
  connect: '#db2777',
  finance: '#2563eb',
  adventure: '#16a34a',
};

export function calculateUrgency(deadline?: string): 'urgent' | 'soon' | 'normal' {
  if (!deadline) return 'normal';

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadlineDate = new Date(deadline);
  deadlineDate.setHours(0, 0, 0, 0);

  const diffDays = Math.ceil((deadlineDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) return 'urgent';
  if (diffDays <= 2) return 'soon';
  return 'normal';
}
