import type { Effort } from '../types/task';
import type { TranslationKey } from '../lib/i18n/translations';

export const EFFORT_CONFIG: Record<Effort, {
  icon: string;
  labelKey: TranslationKey;
  timeKey: TranslationKey;
}> = {
  quick: { icon: '⚡', labelKey: 'task.effort.quick_label', timeKey: 'task.effort.quick_time' },
  medium: { icon: '📦', labelKey: 'task.effort.medium_label', timeKey: 'task.effort.medium_time' },
  long: { icon: '🏔️', labelKey: 'task.effort.long_label', timeKey: 'task.effort.long_time' },
};

// Canonical minute estimate per effort tier — used by TimeAllocationChart
// (when no actual/estimated cost is logged) and by habit check-in to size
// the energy/XP grant that flows through the resource resources.time.
export const EFFORT_MINUTES: Record<Effort, number> = {
  quick: 10,
  medium: 45,
  long: 120,
};
