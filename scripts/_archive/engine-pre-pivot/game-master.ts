// scripts/_archive/engine-pre-pivot/game-master.ts
//
// ARCHIVED 2026-05-19. Operates on the pre-pivot `Epoch` model that was
// removed from the live data path in v1.0 (data migration v16) and v1.6
// (runtime no-ops removed in PR #49). No production caller — the only
// historical consumer was `src/__tests__/game-master.test.ts`, deleted
// alongside this archive. Preserved as a reference for the v2.0 GameData
// rebuild: the trigger heuristics (rebalance / dormancy / pattern shift)
// may be useful if the rebuild reintroduces seasonal-shift detection.
// See `docs/ROADMAP.md` v2.0.

import type { Epoch, EpochTrigger, RewardProposal } from './epoch-types.ts';
import type { LoreProfile, ScriptKGNode } from '../../shared/types.ts';
import type { WeeklyRollup } from '../../analytics/types.ts';

interface CompletedSeason {
  id: string;
  name: string;
  completedAt: string;
}

// ---------------------------------------------------------------------------
// Epoch trigger detection
// ---------------------------------------------------------------------------

/** Minimum category activity percentage to be considered "dominant" for rebalance detection. */
const CATEGORY_DOMINANCE_THRESHOLD = 0.4;

/** Maximum category activity below which a previously-dominant area is considered "dormant". */
const DORMANCY_THRESHOLD = 0.1;

/** Minimum trigger confidence to include in epoch transition proposals. */
const CONFIDENCE_THRESHOLD = 0.6;

/**
 * Analyzes current state and detects epoch transition triggers.
 * Returns triggers with confidence >= CONFIDENCE_THRESHOLD.
 */
export function detectEpochTriggers(
  currentEpoch: Epoch,
  rollup: WeeklyRollup,
  kgNodes: ScriptKGNode[],
  completedSeasons: CompletedSeason[],
): EpochTrigger[] {
  const triggers: EpochTrigger[] = [];

  // 1. Season completed
  for (const season of completedSeasons) {
    triggers.push({
      type: 'season_completed',
      evidence: `Season "${season.name}" completed on ${season.completedAt}`,
      confidence: 0.85,
    });
  }

  // 2. Category rebalance — a non-dominant category now exceeds threshold
  const { categoryBalance } = rollup.trends;
  const dominantCats = new Set(currentEpoch.dominantCategories);
  for (const [cat, pct] of Object.entries(categoryBalance)) {
    if (!dominantCats.has(cat) && pct >= CATEGORY_DOMINANCE_THRESHOLD) {
      triggers.push({
        type: 'category_rebalance',
        evidence: `Category "${cat}" now at ${(pct * 100).toFixed(0)}% (was not dominant)`,
        confidence: Math.min(pct / CATEGORY_DOMINANCE_THRESHOLD * 0.6, 0.9),
      });
    }
  }

  // 3. Dormancy — all dominant categories below threshold
  const allDormant = currentEpoch.dominantCategories.length > 0
    && currentEpoch.dominantCategories.every(
      (cat) => (categoryBalance[cat] ?? 0) < DORMANCY_THRESHOLD,
    );
  if (allDormant) {
    triggers.push({
      type: 'dormancy',
      evidence: `All dominant categories (${currentEpoch.dominantCategories.join(', ')}) below ${DORMANCY_THRESHOLD * 100}% activity`,
      confidence: 0.7,
    });
  }

  // 4. Pattern shift — top confirmed KG value differs from epoch's dominantValues
  const topValues = kgNodes
    .filter((n) => n.type === 'value' && n.status === 'confirmed')
    .sort((a, b) => b.confidence - a.confidence);

  if (topValues.length > 0) {
    const topValueId = topValues[0].id;
    if (!currentEpoch.dominantValues.includes(topValueId)) {
      triggers.push({
        type: 'pattern_shift',
        evidence: `Top KG value is now "${topValues[0].label}" (confidence: ${topValues[0].confidence}), not in current epoch values`,
        confidence: topValues[0].confidence * 0.8,
      });
    }
  }

  // Filter by confidence threshold
  return triggers.filter((t) => t.confidence >= CONFIDENCE_THRESHOLD);
}

// ---------------------------------------------------------------------------
// Reward proposal builder
// ---------------------------------------------------------------------------

interface CompletedEntity {
  type: 'season' | 'chapter' | 'quest';
  id: string;
  name: string;
  description: string;
  category: string;
  completedAt: string;
}

/**
 * Builds a reward proposal for a completed entity.
 * The actual title and narrative are filled by Claude — this builds the
 * proposal shell and prompt context.
 */
export function buildRewardProposalContext(
  entity: CompletedEntity,
  currentEpoch: Epoch,
  loreProfile: LoreProfile,
): { prompt: string; proposal: Omit<RewardProposal, 'proposedTitle' | 'narrative' | 'proposedXP'> } {
  const proposal = {
    id: `reward-${entity.type}-${entity.id}-${Date.now()}`,
    targetType: entity.type,
    targetId: entity.id,
    epochContext: `Current epoch: "${currentEpoch.name}" — ${currentEpoch.theme}`,
  };

  const prompt = [
    `Generate a reward for completing a ${entity.type}.`,
    ``,
    `## Completed ${entity.type}`,
    `- Name: ${entity.name}`,
    `- Description: ${entity.description}`,
    `- Category: ${entity.category}`,
    ``,
    `## Current Epoch`,
    `- Name: ${currentEpoch.name}`,
    `- Theme: ${currentEpoch.theme}`,
    ``,
    `## Player Lore`,
    `- Archetype: ${loreProfile.playerArchetype}`,
    `- Tone: ${loreProfile.preferredTone}`,
    loreProfile.taboos.length > 0 ? `- Avoid: ${loreProfile.taboos.join(', ')}` : '',
    ``,
    `Return JSON:`,
    `{"title": "<2-4 word title>", "xp": <50-500>, "narrative": "<1-2 sentence narrative>"}`,
  ].filter(Boolean).join('\n');

  return { prompt, proposal };
}

// ---------------------------------------------------------------------------
// Epoch narrative prompt builder
// ---------------------------------------------------------------------------

/**
 * Builds the Claude prompt for generating epoch transition narrative.
 */
export function buildEpochNarrativePrompt(
  triggers: EpochTrigger[],
  currentEpoch: Epoch,
  loreProfile: LoreProfile,
  topValues: string[],
  topCategories: string[],
): string {
  return [
    `Propose a new epoch transition for a life management game.`,
    ``,
    `## Current Epoch`,
    `- Name: ${currentEpoch.name}`,
    `- Theme: ${currentEpoch.theme}`,
    `- Started: ${currentEpoch.startDate}`,
    ``,
    `## Transition Triggers`,
    ...triggers.map((t) => `- [${t.type}] ${t.evidence} (confidence: ${t.confidence.toFixed(2)})`),
    ``,
    `## Player Context`,
    `- Archetype: ${loreProfile.playerArchetype}`,
    `- Tone: ${loreProfile.preferredTone}`,
    `- Top values: ${topValues.join(', ') || '(none)'}`,
    `- Top categories: ${topCategories.join(', ') || '(none)'}`,
    loreProfile.taboos.length > 0 ? `- Avoid: ${loreProfile.taboos.join(', ')}` : '',
    ``,
    `Return JSON:`,
    `{"name": "<2-4 word epoch name>", "theme": "<1-2 sentence theme description>", "triggerEvent": "<1 sentence summary of what triggered this>"}`,
  ].filter(Boolean).join('\n');
}
