// scripts/harness/config.ts
//
// Configuration for the Harness pipeline: model selection for each stage
// (planner, generator, evaluator), retry limits, and browser evaluator settings.

import { PATHS } from '../shared/paths.ts';

export { PROJECT_ROOT } from '../shared/paths.ts';

export const HARNESS_CONFIG = {
  models: {
    planner: 'opus' as const,
    generator: 'opus' as const,
    codeEvaluator: 'opus' as const,
    suggestor: 'opus' as const,
    visualEvaluator: 'opus' as const,
  },
  /**
   * Per-stage thinking effort. Maps to the `claude --effort` CLI flag.
   * Stages omitted here run at the CLI's default effort.
   */
  effort: {
    planner: 'max' as const,
    generator: 'medium' as const,
    codeEvaluator: 'high' as const,
  },
  limits: {
    maxEvalRounds: 5,
  },
  paths: PATHS,
  browserEvaluator: {
    previewPort: 4174,
    bridgePort: 3102,
    viewport: { width: 1280, height: 720 },
    timeouts: {
      bridgeReady: 15_000,
      appReady: 15_000,
      navigation: 10_000,
      interaction: 5_000,
    },
  },
} as const;

export type HarnessModel = 'opus' | 'sonnet';
export type HarnessEffort = 'low' | 'medium' | 'high' | 'max';
