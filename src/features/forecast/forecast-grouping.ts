/**
 * Forecast grouping selectors.
 *
 * Pure read-time derivation. No store reads, no side effects. The goal-grouping
 * variant joins a forecast's `linkedEntities[].id` against confirmed KG goal
 * nodes' `linkedEntities` (string IDs). A forecast may appear under multiple
 * goals; orphans land in 'unassigned'.
 */

import type { Forecast } from '../../types/forecast';
import type { KGNode } from '../../lib/kg/types';

export type Grouping = 'flat' | 'goal' | 'type';

export interface ForecastGroup {
  /** Unique key: goal id, forecast type, or 'unassigned'. */
  key: string;
  /** Display label. */
  label: string;
  open: Forecast[];
  resolved: Forecast[];
}

function isResolved(f: Forecast): boolean {
  return !!f.resolvedAt && typeof f.actualOutcome === 'boolean';
}

export function groupForecastsByGoal(
  forecasts: Forecast[],
  kgNodes: KGNode[],
): ForecastGroup[] {
  if (forecasts.length === 0) return [];

  // Build entityId → goalIds[] lookup from confirmed goal nodes.
  const entityToGoals = new Map<string, string[]>();
  const goalLabels = new Map<string, string>();
  for (const node of kgNodes) {
    if (node.type !== 'goal' || node.status !== 'confirmed') continue;
    goalLabels.set(node.id, node.label);
    for (const entityId of node.linkedEntities) {
      const existing = entityToGoals.get(entityId);
      if (existing) existing.push(node.id);
      else entityToGoals.set(entityId, [node.id]);
    }
  }

  const buckets = new Map<string, ForecastGroup>();
  const ensure = (key: string, label: string): ForecastGroup => {
    let g = buckets.get(key);
    if (!g) {
      g = { key, label, open: [], resolved: [] };
      buckets.set(key, g);
    }
    return g;
  };

  for (const f of forecasts) {
    const goalIds = new Set<string>();
    for (const ref of f.linkedEntities) {
      const gs = entityToGoals.get(ref.id);
      if (gs) for (const gid of gs) goalIds.add(gid);
    }
    if (goalIds.size === 0) {
      const g = ensure('unassigned', 'Unassigned');
      if (isResolved(f)) g.resolved.push(f);
      else g.open.push(f);
    } else {
      for (const gid of goalIds) {
        const g = ensure(gid, goalLabels.get(gid) ?? gid);
        if (isResolved(f)) g.resolved.push(f);
        else g.open.push(f);
      }
    }
  }

  // Stable order: goal groups (by label asc), then 'unassigned' last.
  const goalGroups = [...buckets.values()].filter((g) => g.key !== 'unassigned');
  goalGroups.sort((a, b) => a.label.localeCompare(b.label));
  const unassigned = buckets.get('unassigned');
  return unassigned ? [...goalGroups, unassigned] : goalGroups;
}

export function groupForecastsByType(forecasts: Forecast[]): ForecastGroup[] {
  if (forecasts.length === 0) return [];
  const buckets = new Map<string, ForecastGroup>();
  for (const f of forecasts) {
    let g = buckets.get(f.type);
    if (!g) {
      g = { key: f.type, label: f.type, open: [], resolved: [] };
      buckets.set(f.type, g);
    }
    if (isResolved(f)) g.resolved.push(f);
    else g.open.push(f);
  }
  return [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
}
