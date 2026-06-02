// scripts/_archive/engine-pre-pivot/epoch-types.ts
//
// ARCHIVED 2026-05-19. These are the pre-pivot Epoch + RewardProposal types
// that backed the world-engine narrative system removed across v1.0 (data
// migration v16) and v1.6 (runtime no-ops removed in PR #49). Extracted from
// the original `scripts/engine/types.ts` so the archived `game-master.ts`
// in this directory remains internally consistent as a historical artifact.
//
// Not imported by any live code. Do not resurrect without first checking
// whether the v2.0 GameData rebuild has redefined the entity model — see
// `docs/ROADMAP.md` v2.0 and `docs/architecture-debt.md`.

export interface Epoch {
  id: string;
  name: string;
  theme: string;
  startDate: string;
  endDate: string | null;
  /** Human-readable description of what caused this epoch */
  triggerEvent: string;
  /** KG value node IDs that defined this epoch */
  dominantValues: string[];
  /** Life area categories (e.g., "Work", "Health") that dominated activity */
  dominantCategories: string[];
}

export type EpochTriggerType =
  | 'season_completed'
  | 'pattern_shift'
  | 'category_rebalance'
  | 'dormancy'
  | 'manual';

export interface EpochTrigger {
  type: EpochTriggerType;
  evidence: string;
  /** 0-1 confidence score; triggers below 0.6 are filtered out */
  confidence: number;
}

export interface EpochProposal {
  currentEpoch: Epoch;
  proposedEpoch: Omit<Epoch, 'id' | 'endDate'>;
  reason: string;
  confidence: number;
  triggers: EpochTrigger[];
}

export interface RewardProposal {
  id: string;
  targetType: 'season' | 'chapter' | 'quest';
  targetId: string;
  proposedTitle: string;
  proposedXP: number;
  narrative: string;
  epochContext: string;
}
