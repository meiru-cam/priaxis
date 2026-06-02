// scripts/harness/trajectory.ts
// Trajectory JSONL types and read/write helpers for DPO/GRPO training data.

import { existsSync, readdirSync } from 'fs';
import { join } from 'path';
import { appendJsonlEntry, readJsonlFile } from '../shared/jsonl.ts';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface KGSnapshotNode {
  id: string;
  label: string;
  confidence: number;
}

export interface KGSnapshot {
  values: KGSnapshotNode[];
  goals: KGSnapshotNode[];
  patterns: KGSnapshotNode[];
}

export interface AppContext {
  active_quests: number;
  neglected_seasons: string[];
  recent_completions: number;
  days_since_synthesis: number;
}

export interface Candidate {
  title: string;
  rationale: string;
  kg_evidence: string[];
  category: 'incremental' | 'gap-filling' | 'ambitious';
}

export type HumanAction = 'chosen' | 'modified' | 'skip' | 'rejected';

export interface ProposalEntry {
  id: string;
  timestamp: string;
  type: 'proposal';
  kg_snapshot: KGSnapshot;
  app_context: AppContext;
  candidates: Candidate[];
  human_action: HumanAction;
  chosen_idx: number | null;
  human_edit: string | null;
  rejection_reason: string | null;
}

export interface RewardComponents {
  /** 1 if pipeline passed, 0 if failed */
  implementation_success: number;
  /** Number of generator-evaluator rounds needed */
  rounds_needed: number;
  /** Code quality score from evaluator rubric (0-1, derived from criteria checkboxes) */
  code_quality_score: number;
  /** Alignment with KG values (0-1, derived from KG label overlap with spec) */
  value_alignment: number;
  /** User satisfaction rating (1-5, null if skipped) */
  user_satisfaction: number | null;
  /** 7-day retention signal (null until backfilled via backfill-retention.ts) */
  retention_7d: number | null;
}

export interface OutcomeEntry {
  id: string;
  type: 'outcome';
  run_id: string;
  verdict: 'PASS' | 'FAIL';
  rounds: number;
  reward_components: RewardComponents;
}

export type TrajectoryEntry = ProposalEntry | OutcomeEntry;

// ---------------------------------------------------------------------------
// Functions
// ---------------------------------------------------------------------------

/**
 * Returns the JSONL file path for a given date string.
 */
export function getTrajectoryPath(trajDir: string, dateStr: string): string {
  return join(trajDir, `${dateStr}.jsonl`);
}

/**
 * Appends a trajectory entry as a single JSON line to the given file.
 * Creates the parent directory if it doesn't exist.
 */
export function appendTrajectoryEntry(filePath: string, entry: TrajectoryEntry): void {
  appendJsonlEntry(filePath, entry);
}

/**
 * Reads all .jsonl files from the last N days in the trajectory directory.
 * Returns only proposal entries, skipping malformed lines and outcome entries.
 */
export function readTrajectoryHistory(trajDir: string, lookbackDays: number): ProposalEntry[] {
  if (!existsSync(trajDir)) {
    return [];
  }

  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - lookbackDays);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const files = readdirSync(trajDir)
    .filter((f) => f.endsWith('.jsonl'))
    .filter((f) => f.slice(0, 10) >= cutoffStr)
    .sort();

  const proposals: ProposalEntry[] = [];

  for (const file of files) {
    const entries = readJsonlFile<TrajectoryEntry>(join(trajDir, file));
    for (const entry of entries) {
      if (entry.type === 'proposal') proposals.push(entry as ProposalEntry);
    }
  }

  return proposals;
}

/**
 * Reads all .jsonl files from the last N days in the trajectory directory.
 * Returns only outcome entries, skipping malformed lines and proposal entries.
 */
export function readOutcomeHistory(trajDir: string, lookbackDays: number): OutcomeEntry[] {
  if (!existsSync(trajDir)) {
    return [];
  }

  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - lookbackDays);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const files = readdirSync(trajDir)
    .filter((f) => f.endsWith('.jsonl'))
    .filter((f) => f.slice(0, 10) >= cutoffStr)
    .sort();

  const outcomes: OutcomeEntry[] = [];

  for (const file of files) {
    const entries = readJsonlFile<TrajectoryEntry>(join(trajDir, file));
    for (const entry of entries) {
      if (entry.type === 'outcome') outcomes.push(entry as OutcomeEntry);
    }
  }

  return outcomes;
}
