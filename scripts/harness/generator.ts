// scripts/harness/generator.ts

/**
 * Generator stage — implements the spec in an isolated git worktree.
 * Input:  runs/<id>/spec.md + optional feedback from evaluator
 * Output: git branch with commits + runs/<id>/generator-report-rN.md
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { HARNESS_CONFIG, PROJECT_ROOT, type HarnessModel } from './config.ts';
import { runClaude, writeRunFile, runNpmCheck } from './utils.ts';

export interface GeneratorResult {
  success: boolean;
  branchName: string;
  worktreePath: string;
  checkPassed: boolean;
  reportPath: string;
}

const GENERATOR_SYSTEM_PROMPT = `\
You are the Generator stage of an automated development harness. Your job is to \
implement the provided specification exactly — no more, no less.

Project working directory: ${PROJECT_ROOT}

Rules you MUST follow:
1. Read the spec thoroughly before writing any code.
2. Follow existing code patterns and conventions in the codebase (naming, imports, \
   file structure, styled-components usage, TypeScript strictness).
3. Do NOT overbuild — implement only what the spec asks for.
4. Write tests for any new logic where the spec calls for it.
5. After implementing, run \`npm run check\` to confirm the build passes.
6. Commit your work with a clear, conventional commit message.
7. Do not modify files outside the scope described in the spec's "Affected Files" section.
`;

/**
 * Generator stage — implements the spec in an isolated git worktree.
 */
export async function runGenerator(
  runDir: string,
  round: number,
  feedback?: string,
): Promise<GeneratorResult> {
  // Derive run ID from the run directory name
  const runId = basename(runDir);

  const model: HarnessModel = HARNESS_CONFIG.models.generator;

  const branchName = `harness/${runId}-r${round}`;
  const worktreePath = join(PROJECT_ROOT, '.worktrees', 'harness', `${runId}-r${round}`);

  // 1. Read the spec
  const specPath = join(runDir, 'spec.md');
  let spec: string;
  try {
    spec = readFileSync(specPath, 'utf8').trim();
  } catch {
    const reportContent = buildReport({ model, durationMs: 0, stdout: '', stderr: `Failed to read spec at ${specPath}` });
    const reportPath = writeRunFile(runDir, `generator-report-r${round}.md`, reportContent);
    return { success: false, branchName, worktreePath, checkPassed: false, reportPath };
  }

  // 2. Create git worktree
  try {
    _createWorktreeAt(branchName, worktreePath);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const reportContent = buildReport({ model, durationMs: 0, stdout: '', stderr: `Worktree creation failed: ${errMsg}` });
    const reportPath = writeRunFile(runDir, `generator-report-r${round}.md`, reportContent);
    return { success: false, branchName, worktreePath, checkPassed: false, reportPath };
  }

  // 3. Build the Claude prompt
  const prompt = buildPrompt({ spec, feedback });

  // 4. Invoke Claude (effort = medium for both initial and escalated rounds)
  const result = await runClaude(prompt, {
    model,
    effort: HARNESS_CONFIG.effort.generator,
    cwd: worktreePath,
    timeoutMs: 600_000,
  });

  // 5. Write generator report
  const reportContent = buildReport({
    model,
    durationMs: result.durationMs,
    stdout: result.stdout,
    stderr: result.stderr,
  });
  const reportPath = writeRunFile(runDir, `generator-report-r${round}.md`, reportContent);

  // 6. Run npm check
  const checkResult = runNpmCheck(worktreePath);

  if (!checkResult.success) {
    // Give Claude one more shot to fix the build
    const fixPrompt = buildFixPrompt(checkResult.output);

    const fixResult = await runClaude(fixPrompt, {
      model,
      effort: HARNESS_CONFIG.effort.generator,
      cwd: worktreePath,
      timeoutMs: 600_000,
    });

    // Log fix attempt results
    writeRunFile(runDir, `fix-attempt-r${round}.md`, [
      `# Fix Attempt (Round ${round})`,
      ``,
      `**Model:** ${model}`,
      `**Duration:** ${fixResult.durationMs}ms`,
      `**Exit code:** ${fixResult.exitCode}`,
      ``,
      `## stdout`,
      '```',
      fixResult.stdout || '(empty)',
      '```',
      ``,
      `## stderr`,
      '```',
      fixResult.stderr || '(empty)',
      '```',
    ].join('\n'));

    // Run final check
    const finalCheckResult = runNpmCheck(worktreePath);
    writeRunFile(runDir, `check-output-r${round}.txt`, finalCheckResult.output);

    return {
      success: result.exitCode === 0,
      branchName,
      worktreePath,
      checkPassed: finalCheckResult.success,
      reportPath,
    };
  }

  // Check passed on first attempt
  writeRunFile(runDir, `check-output-r${round}.txt`, checkResult.output);

  return {
    success: result.exitCode === 0,
    branchName,
    worktreePath,
    checkPassed: true,
    reportPath,
  };
}

// ---------------------------------------------------------------------------
// Prompt builders
// ---------------------------------------------------------------------------

function buildPrompt({ spec, feedback }: { spec: string; feedback?: string }): string {
  const parts: string[] = [
    GENERATOR_SYSTEM_PROMPT,
    '',
    '---',
    '## Spec',
    '',
    spec,
  ];

  if (feedback) {
    parts.push(
      '',
      '---',
      '## Evaluator Feedback (previous round failed — fix these issues)',
      '',
      feedback,
      '',
      'Address every point in the feedback above before committing.',
    );
  }

  parts.push(
    '',
    '---',
    'Now implement the spec. When done, run `npm run check` and commit your work.',
  );

  return parts.join('\n');
}

function buildFixPrompt(checkOutput: string): string {
  return [
    'The `npm run check` command failed. Fix all errors and warnings, then commit the fixes.',
    '',
    '## Check output',
    '```',
    checkOutput || '(empty)',
    '```',
    '',
    'Do not change anything unrelated to these errors. When all errors are resolved, run `npm run check` again to confirm, then commit.',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Report builder
// ---------------------------------------------------------------------------

function buildReport({
  model,
  durationMs,
  stdout,
  stderr,
}: {
  model: string;
  durationMs: number;
  stdout: string;
  stderr: string;
}): string {
  return [
    `# Generator Report`,
    ``,
    `**Model:** ${model}`,
    `**Duration:** ${(durationMs / 1000).toFixed(1)}s`,
    ``,
    `## stdout`,
    '```',
    stdout || '(empty)',
    '```',
    ``,
    `## stderr`,
    '```',
    stderr || '(empty)',
    '```',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Internal worktree helper
// ---------------------------------------------------------------------------

/**
 * Creates the worktree at the exact path we want.
 * Branch names contain slashes (e.g. harness/abc-r1), so we call git
 * directly with the explicit target path to avoid unexpected nested dirs.
 */
function _createWorktreeAt(branchName: string, worktreePath: string): void {
  // Ensure parent directory exists
  const parentDir = join(worktreePath, '..');
  mkdirSync(parentDir, { recursive: true });

  // git worktree add requires the target path to not exist as a directory
  rmSync(worktreePath, { recursive: true, force: true });

  try {
    execFileSync('git', ['worktree', 'add', '-b', branchName, worktreePath], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
    });
  } catch {
    // Clean up stale worktree entries and branch from a previous aborted run
    try {
      execFileSync('git', ['worktree', 'prune'], { cwd: PROJECT_ROOT, stdio: 'inherit' });
    } catch { /* ignore */ }
    try {
      execFileSync('git', ['branch', '-D', branchName], { cwd: PROJECT_ROOT, stdio: 'inherit' });
    } catch { /* ignore if branch doesn't exist */ }
    execFileSync('git', ['worktree', 'add', '-b', branchName, worktreePath], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
    });
  }
}
