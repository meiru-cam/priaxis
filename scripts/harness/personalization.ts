// scripts/harness/personalization.ts
// Computes personalization signal from harness trajectory data for the
// suggest pipeline (`./suggest.ts`). Moved here from `scripts/engine/` on
// 2026-05-19 (the rest of `engine/` was archived as pre-pivot dead code).

import type { ProposalEntry, OutcomeEntry } from './trajectory.ts';
import type { WeeklyRollup } from '../analytics/types.ts';
import type { ScriptKGNode, LoreProfile } from '../shared/types.ts';

// ---------------------------------------------------------------------------
// Personalization types (live alongside their only consumer)
// ---------------------------------------------------------------------------

export interface CategoryPreference {
  category: string;
  /** Fraction of times this category was chosen when offered (0-1) */
  acceptRate: number;
  /** Global pipeline pass rate across all categories (not per-category) */
  passRate: number;
}

export interface PersonalizationContext {
  activeValues: string[];
  activeGoals: string[];
  preferredCategories: CategoryPreference[];
  /** Titles of recently rejected suggestions (avoid re-proposing) */
  recentRejections: string[];
  categoryBalance: Record<string, number>;
  neglectedAreas: string[];
  preferredTone: 'epic' | 'grounded' | 'playful';
  playerArchetype: string;
}

// ---------------------------------------------------------------------------
// Category preference computation
// ---------------------------------------------------------------------------

/**
 * Computes accept/pass rates per suggestion category from trajectory data.
 */
export function computePreferredCategories(
  proposals: ProposalEntry[],
  outcomes: OutcomeEntry[],
): CategoryPreference[] {
  if (proposals.length === 0) return [];

  // Count how many times each category was offered vs chosen
  const offered: Record<string, number> = {};
  const accepted: Record<string, number> = {};

  for (const p of proposals) {
    for (const c of p.candidates) {
      offered[c.category] = (offered[c.category] ?? 0) + 1;
    }
    if ((p.human_action === 'chosen' || p.human_action === 'modified') && p.chosen_idx !== null) {
      const chosenCat = p.candidates[p.chosen_idx].category;
      accepted[chosenCat] = (accepted[chosenCat] ?? 0) + 1;
    }
  }

  // Build outcome lookup by run_id for pass rate computation
  const passCount = outcomes.filter((o) => o.verdict === 'PASS').length;
  const totalOutcomes = outcomes.length;
  const overallPassRate = totalOutcomes > 0 ? passCount / totalOutcomes : 0;

  const categories = new Set([...Object.keys(offered)]);
  return [...categories].map((cat) => ({
    category: cat,
    acceptRate: (accepted[cat] ?? 0) / (offered[cat] ?? 1),
    passRate: overallPassRate,
  }));
}

// ---------------------------------------------------------------------------
// Neglected areas detection
// ---------------------------------------------------------------------------

const DECLINE_THRESHOLD = 0.15; // 15% drop = neglected

/**
 * Identifies categories with significant decline between two balance snapshots.
 */
export function computeNeglectedAreas(
  current: Record<string, number>,
  previous: Record<string, number>,
): string[] {
  const neglected: string[] = [];
  for (const [cat, prevPct] of Object.entries(previous)) {
    const currPct = current[cat] ?? 0;
    if (prevPct - currPct >= DECLINE_THRESHOLD) {
      neglected.push(cat);
    }
  }
  return neglected;
}

// ---------------------------------------------------------------------------
// Full personalization context builder
// ---------------------------------------------------------------------------

/**
 * Builds the complete PersonalizationContext from all available data sources.
 */
export function buildPersonalizationContext(
  kgNodes: ScriptKGNode[],
  proposals: ProposalEntry[],
  outcomes: OutcomeEntry[],
  currentRollup: WeeklyRollup | null,
  previousRollup: WeeklyRollup | null,
  loreProfile: LoreProfile,
): PersonalizationContext {
  // Top confirmed values and goals from KG
  const activeValues = kgNodes
    .filter((n) => n.type === 'value' && n.status === 'confirmed')
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 5)
    .map((n) => n.label);

  const activeGoals = kgNodes
    .filter((n) => n.type === 'goal' && n.status === 'confirmed')
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 5)
    .map((n) => n.label);

  // Category preferences from trajectory
  const preferredCategories = computePreferredCategories(proposals, outcomes);

  // Recent rejections
  const recentRejections = proposals
    .filter((p) => p.human_action === 'rejected')
    .slice(-10)
    .flatMap((p) => p.candidates.map((c) => c.title));

  // Analytics
  const categoryBalance = currentRollup?.trends.categoryBalance ?? {};
  const previousBalance = previousRollup?.trends.categoryBalance ?? {};
  const neglectedAreas = computeNeglectedAreas(categoryBalance, previousBalance);

  return {
    activeValues,
    activeGoals,
    preferredCategories,
    recentRejections,
    categoryBalance,
    neglectedAreas,
    preferredTone: loreProfile.preferredTone,
    playerArchetype: loreProfile.playerArchetype,
  };
}
