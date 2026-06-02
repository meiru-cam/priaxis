/**
 * Brier-score helpers for the Forecast tab calibration ring.
 *
 * Brier = mean((p - actual)^2) for binary forecasts. 0 = perfect, 1 = worst.
 * A flat coin-flip strategy averages 0.25; better-than-random forecasts beat it.
 */

import type { Forecast } from '../../types/forecast';

export interface CalibrationSummary {
  /** Number of resolved forecasts used in the score. */
  resolvedCount: number;
  /** Mean Brier score over resolved forecasts. `null` if no resolutions yet. */
  brier: number | null;
}

export function computeCalibration(forecasts: Forecast[]): CalibrationSummary {
  const resolved = forecasts.filter((f) => f.resolvedAt && typeof f.actualOutcome === 'boolean');
  if (resolved.length === 0) {
    return { resolvedCount: 0, brier: null };
  }
  const total = resolved.reduce((sum, f) => {
    const actual = f.actualOutcome ? 1 : 0;
    const diff = f.probability - actual;
    return sum + diff * diff;
  }, 0);
  return { resolvedCount: resolved.length, brier: total / resolved.length };
}

/**
 * Brier score → 0..1 progress fill for the ring. Lower Brier = more fill.
 * 0 → 1.0 fill (perfect), 0.25 (coin-flip baseline) → 0.5, 1 → 0.
 */
export function brierToRingFill(brier: number | null): number {
  if (brier === null) return 0;
  const clamped = Math.max(0, Math.min(1, brier));
  return 1 - clamped;
}
