/**
 * Resolve a Forecast's category (career / curiosity / connect / finance / adventure)
 * by walking its linkedEntities back to the owning season.
 */

import type { Forecast } from '../../types/forecast';
import type { MainQuest, Season } from '../../types/task';
import type { ValueTag } from '../../types/reflection';
import { VALUE_TAGS } from '../../types/reflection';

const VALUE_SET = new Set<string>(VALUE_TAGS);

function asValueTag(v: string | undefined): ValueTag | null {
  return v && VALUE_SET.has(v) ? (v as ValueTag) : null;
}

/**
 * First ValueTag of a season's `values` array, falling back to `category` for
 * pre-v17 data. Returns null if nothing matches.
 */
function seasonValueTag(season: Season | undefined): ValueTag | null {
  if (!season) return null;
  for (const v of season.values ?? []) {
    const tag = asValueTag(v);
    if (tag) return tag;
  }
  return asValueTag(season.category);
}

export function categoryForForecast(
  forecast: Forecast,
  seasons: Season[],
  quests: MainQuest[],
): ValueTag | null {
  for (const link of forecast.linkedEntities) {
    if (link.kind === 'season') {
      const season = seasons.find((s) => s.id === link.id);
      const tag = seasonValueTag(season);
      if (tag) return tag;
    } else if (link.kind === 'quest') {
      const quest = quests.find((q) => q.id === link.id);
      if (!quest) continue;
      const season = seasons.find((s) => s.id === quest.seasonId);
      const tag = seasonValueTag(season);
      if (tag) return tag;
    } else if (link.kind === 'value') {
      const tag = asValueTag(link.id);
      if (tag) return tag;
    }
  }
  return null;
}
