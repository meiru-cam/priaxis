// scripts/orchestrator/config.ts
//
// Configuration for the weekly synthesis orchestrator: Claude model selection,
// Obsidian vault integration, and output directory paths.

import { PATHS } from '../shared/paths.ts';

export const SYNTHESIS_CONFIG = {
  model: 'claude-sonnet-4-5-20250514',
  vaultPath: process.env.OBSIDIAN_VAULT_PATH || '',
  schedule: 'Sundays at 8pm',
  paths: {
    runsDir: PATHS.synthesisDir,
    analyticsDir: PATHS.analyticsDir,
    epochsDir: PATHS.epochsDir,
  },
} as const;
