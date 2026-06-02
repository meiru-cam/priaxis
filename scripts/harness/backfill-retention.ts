// scripts/harness/backfill-retention.ts — Backfill 7-day retention signal
//
// Usage: npx tsx scripts/harness/backfill-retention.ts [--dry-run]
//
// Scans trajectory JSONL outcome entries that are 7+ days old and have
// retention_7d: null. For each, checks if the harness branch was merged
// into main (code retained) and updates the entry in-place.
//
// The retention signal is binary:
//   1 = branch was merged (or code is present on main)
//   0 = branch was NOT merged (abandoned or reverted)

import { execFileSync } from 'child_process';
import { existsSync, readdirSync } from 'fs';
import { join } from 'path';
import { HARNESS_CONFIG, PROJECT_ROOT } from './config.ts';
import type { TrajectoryEntry, OutcomeEntry } from './trajectory.ts';
import { readJsonlFile, writeJsonlFile } from '../shared/jsonl.ts';

// ---------------------------------------------------------------------------
// CLI flags
// ---------------------------------------------------------------------------

const DRY_RUN = process.argv.includes('--dry-run');
const RETENTION_DAYS = 7;

// ---------------------------------------------------------------------------
// Git helpers
// ---------------------------------------------------------------------------

/**
 * Checks if a branch name has been merged into main.
 * Looks for the branch in `git branch --merged main`.
 */
function isBranchMerged(branchName: string): boolean {
  try {
    const output = execFileSync('git', ['branch', '--merged', 'main'], {
      cwd: PROJECT_ROOT,
      encoding: 'utf8',
    });
    // Branches are listed one per line, possibly with leading spaces and * prefix
    return output.split('\n').some((line) => line.trim().replace(/^\*\s*/, '') === branchName);
  } catch {
    return false;
  }
}

/**
 * Checks if a branch exists at all (local).
 */
function branchExists(branchName: string): boolean {
  try {
    execFileSync('git', ['rev-parse', '--verify', branchName], {
      cwd: PROJECT_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Tries to find the harness branch name for a given run ID.
 * Convention: harness/{runId}-r{round}
 */
function findHarnessBranch(runId: string): string | null {
  try {
    const output = execFileSync('git', ['branch', '--list', `harness/${runId}-*`], {
      cwd: PROJECT_ROOT,
      encoding: 'utf8',
    });
    const branches = output.split('\n').map((l) => l.trim().replace(/^\*\s*/, '')).filter(Boolean);
    // Return the highest round branch
    return branches.sort().reverse()[0] ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main(): void {
  const trajDir = HARNESS_CONFIG.paths.trajectoriesDir;
  if (!existsSync(trajDir)) {
    console.log('No trajectory directory found. Nothing to backfill.');
    return;
  }

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - RETENTION_DAYS);
  const cutoffStr = cutoffDate.toISOString().slice(0, 10);

  const files = readdirSync(trajDir)
    .filter((f) => f.endsWith('.jsonl'))
    .filter((f) => f.slice(0, 10) <= cutoffStr) // only files old enough for retention
    .sort();

  if (files.length === 0) {
    console.log(`No trajectory files older than ${RETENTION_DAYS} days. Nothing to backfill.`);
    return;
  }

  console.log(`Scanning ${files.length} trajectory file(s) for retention backfill...`);
  if (DRY_RUN) console.log('(DRY RUN — no files will be modified)\n');

  let updated = 0;
  const skipped = 0;
  let alreadyFilled = 0;

  for (const file of files) {
    const filePath = join(trajDir, file);
    const entries = readJsonlFile<TrajectoryEntry>(filePath);
    let modified = false;

    for (const entry of entries) {
      if (entry.type !== 'outcome') continue;
      const outcome = entry as OutcomeEntry;

      // Skip if retention already filled
      if (outcome.reward_components.retention_7d !== null) {
        alreadyFilled++;
        continue;
      }

      // Try to find the branch for this run
      const branch = findHarnessBranch(outcome.run_id);

      let retention: number;
      if (!branch) {
        // No branch found — if the pipeline passed, assume it was merged and cleaned up
        retention = outcome.verdict === 'PASS' ? 1 : 0;
      } else if (isBranchMerged(branch)) {
        retention = 1;
      } else if (branchExists(branch)) {
        // Branch exists but not merged — abandoned
        retention = 0;
      } else {
        // Branch was deleted — if PASS, likely merged then cleaned up
        retention = outcome.verdict === 'PASS' ? 1 : 0;
      }

      const prefix = DRY_RUN ? '[dry-run]' : '[update]';
      console.log(`  ${prefix} ${outcome.run_id}: retention_7d = ${retention} (branch: ${branch ?? 'not found'}, verdict: ${outcome.verdict})`);

      outcome.reward_components.retention_7d = retention;
      modified = true;
      updated++;
    }

    if (modified && !DRY_RUN) {
      writeJsonlFile(filePath, entries);
    }
  }

  console.log(`\nDone. Updated: ${updated}, Already filled: ${alreadyFilled}, Skipped: ${skipped}`);
  if (DRY_RUN && updated > 0) {
    console.log('Run without --dry-run to apply changes.');
  }
}

main();
