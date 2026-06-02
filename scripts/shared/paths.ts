// scripts/shared/paths.ts
//
// Single source of truth for project-level paths used across all scripts.
// Subsystem configs (harness, orchestrator) import from here rather than
// computing PROJECT_ROOT independently.

import { resolve } from 'path';

/** Absolute path to the repository root. */
export const PROJECT_ROOT = resolve(import.meta.dirname, '../..');

/** Shared directory paths used by multiple script subsystems. */
export const PATHS = {
  /** Root runs directory */
  runsDir: resolve(PROJECT_ROOT, 'runs'),
  /** Harness sandbox for worktrees */
  sandboxDir: resolve(PROJECT_ROOT, 'sandbox'),
  /** Trajectory JSONL files for DPO/GRPO training */
  trajectoriesDir: resolve(PROJECT_ROOT, 'runs', 'trajectories'),
  /** Daily/weekly analytics JSON files */
  analyticsDir: resolve(PROJECT_ROOT, 'runs', 'analytics'),
  /** Epoch proposal JSON files */
  epochsDir: resolve(PROJECT_ROOT, 'runs', 'epochs'),
  /** Council conversation JSONL logs */
  councilSessionsDir: resolve(PROJECT_ROOT, 'runs', 'council-sessions'),
  /** Weekly synthesis run logs */
  synthesisDir: resolve(PROJECT_ROOT, 'runs', 'synthesis'),
  /** Exported DPO/SFT training data (gitignored) */
  trainingDataDir: resolve(PROJECT_ROOT, 'training-data'),
} as const;
