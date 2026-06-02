// src/lib/season-range.ts
//
// Canonical Season → time-range accessor. Reads only the canonical fields
// `startDate / endDate / completedAt` defined on `Season` in `types/task.ts`.
//
// Why this exists: panes like QuarterPane were defensively reading both the
// canonical names and legacy ghost names (`startedAt` / `endedAt`) via `??`
// chains — see QuarterPane.tsx T15 TODO. The canonical type never carried
// those legacy fields, so this helper centralizes the parsing and lets
// callers drop the `??` clutter.

import type { Season } from '../types/task';

export interface SeasonRange {
  /** Always present — `startDate` is required on Season. */
  start: Date;
  /**
   * `endDate` if set, else `completedAt`, else `null`. Open-ended seasons
   * (active, no completion) return `null` so callers explicitly decide how
   * to treat them (typical: cap at `new Date()` for overlap checks).
   */
  end: Date | null;
  /** True iff `end` is non-null (i.e., the season has a recorded end). */
  ended: boolean;
}

/**
 * Resolve a Season's time range from its canonical date fields.
 * Prefers `endDate` over `completedAt` when both are present, on the theory
 * that `endDate` is the planned/declared end and `completedAt` is just the
 * stamp of when the user clicked done.
 */
export function getSeasonRange(season: Season): SeasonRange {
  const start = new Date(season.startDate);
  const endIso = season.endDate ?? season.completedAt;
  const end = endIso ? new Date(endIso) : null;
  return { start, end, ended: end !== null };
}
