import type { Season } from '../../../types/task';
import { isDateInFuture } from '../../../lib/hierarchy-status';
import { toDateKey } from '../../../stores/helpers/date-utils';

export interface SeasonWizardDraft {
  name: string;
  description: string;
  category: string;
  startDate: string;
  endDate: string;
  important: boolean;
  context: string;
  attainable: string;
  motivation: string;
  reward: string;
  rewardTitle: string;
}

export function toIntOrZero(value: number | string): number {
  const parsed = Number.parseInt(String(value), 10);
  if (Number.isNaN(parsed) || parsed < 0) return 0;
  return parsed;
}

export function emptyDraft(): SeasonWizardDraft {
  return {
    name: '',
    description: '',
    category: 'career',
    startDate: toDateKey(new Date()),
    endDate: '',
    important: false,
    context: '',
    attainable: '',
    motivation: '',
    reward: '',
    rewardTitle: '',
  };
}

export function draftFromSeason(season: Season): SeasonWizardDraft {
  return {
    name: season.name,
    description: season.description || '',
    category: season.category,
    startDate: season.startDate,
    endDate: season.endDate || '',
    important: season.important ?? false,
    context: season.context || '',
    attainable: season.attainable || '',
    motivation: season.motivation || '',
    reward: season.reward || '',
    rewardTitle: season.rewardTitle || '',
  };
}

/**
 * Resolve the season's lifecycle status from start date + previous status:
 *  - new season: locked if startDate is future, else active
 *  - editing: preserve completed/archived; preserve paused if it would otherwise become active;
 *    otherwise recompute from startDate
 */
export function resolveSeasonStatus(
  startDate: string,
  prev: Season | null | undefined,
): Season['status'] {
  const auto = isDateInFuture(startDate) ? 'locked' : 'active';
  if (!prev) return auto;
  if (prev.status === 'completed' || prev.status === 'archived') return prev.status;
  if (prev.status === 'paused' && auto === 'active') return 'paused';
  return auto;
}

export function buildSeasonPayload(
  draft: SeasonWizardDraft,
  prev: Season | null | undefined,
): Partial<Season> {
  // We intentionally don't write rewardXP here — the field was removed from
  // the form. Existing seasons keep whatever rewardXP value they had (the
  // store merges this Partial<Season> over the prior season).
  return {
    name: draft.name.trim(),
    description: draft.description.trim() || undefined,
    category: draft.category,
    startDate: draft.startDate,
    endDate: draft.endDate || undefined,
    status: resolveSeasonStatus(draft.startDate, prev),
    // level/experience were removed from the Season type in v23b — both are
    // derived on read now, so we no longer write them here.
    rewardTitle: draft.rewardTitle.trim() || undefined,
    important: draft.important,
    context: draft.context.trim() || undefined,
    attainable: draft.attainable.trim() || undefined,
    motivation: draft.motivation.trim() || undefined,
    reward: draft.reward.trim() || undefined,
  };
}

export function canSubmit(draft: Pick<SeasonWizardDraft, 'name' | 'category' | 'startDate'>): boolean {
  return !!(draft.name.trim() && draft.category && draft.startDate);
}
