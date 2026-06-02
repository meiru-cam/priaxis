// scripts/harness/utils.ts

import { execFile, execFileSync } from 'child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { PROJECT_ROOT } from './config.ts';
import type { HarnessModel, HarnessEffort } from './config.ts';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ClaudeResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

export interface RunClaudeOpts {
  model: HarnessModel;
  /** Optional thinking effort. Maps to `claude --effort <level>`. */
  effort?: HarnessEffort;
  cwd?: string;
  timeoutMs?: number;
}

// ---------------------------------------------------------------------------
// Claude runner
// ---------------------------------------------------------------------------

/**
 * Runs Claude Code CLI in non-interactive print mode.
 */
export function runClaude(prompt: string, opts: RunClaudeOpts): Promise<ClaudeResult> {
  const { model, effort, cwd, timeoutMs = 600_000 } = opts;

  return new Promise((resolve, reject) => {
    const start = Date.now();
    const args = ['-p', '--model', model];
    if (effort) args.push('--effort', effort);
    args.push('--output-format', 'text', prompt);

    let child;
    try {
      child = execFile(
        'claude',
        args,
        { cwd, timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 },
        (error, stdout, stderr) => {
          const durationMs = Date.now() - start;
          const exitCode = (error as NodeJS.ErrnoException & { status?: number })?.status
            ?? (error ? 1 : 0);
          resolve({ stdout, stderr, exitCode, durationMs });
        },
      );
    } catch (err) {
      reject(err);
      return;
    }

    // Reject if the child process emits an error (e.g. binary not found via ENOENT)
    child.on('error', (err) => {
      reject(err);
    });

    // Close stdin so Claude doesn't wait for piped input
    child.stdin?.end();

    child.stderr?.on('data', (chunk: Buffer) => {
      process.stderr.write(chunk);
    });
  });
}


// ---------------------------------------------------------------------------
// Run directory helpers
// ---------------------------------------------------------------------------

/**
 * Creates a timestamped run directory under runsDir.
 * Format: runs/YYYY-MM-DDTHH-mm-ss
 */
export function createRunDir(runsDir: string): string {
  const now = new Date();
  const stamp = now
    .toISOString()
    .replace(/\.\d{3}Z$/, '')  // drop milliseconds + Z
    .replace(/:/g, '-');        // colons → dashes (filesystem-safe)
  const runDir = join(runsDir, stamp);
  mkdirSync(runDir, { recursive: true });
  return runDir;
}

/**
 * Reads a file, returning empty string if missing.
 */
export function readFileSafe(path: string): string {
  if (!existsSync(path)) return '';
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

/**
 * Writes content to a file inside runDir, returning the full path.
 */
export function writeRunFile(runDir: string, filename: string, content: string): string {
  const filePath = join(runDir, filename);
  writeFileSync(filePath, content, 'utf8');
  return filePath;
}

// ---------------------------------------------------------------------------
// Git helpers
// ---------------------------------------------------------------------------

/**
 * Removes a git worktree. Silently ignores errors.
 */
export function removeWorktree(path: string): void {
  try {
    execFileSync('git', ['worktree', 'remove', '--force', path], {
      cwd: PROJECT_ROOT,
      stdio: 'inherit',
    });
  } catch {
    // silently ignore
  }
}

/**
 * Returns the output of `git diff main...{branchName}`.
 */
export function getGitDiff(branchName: string): string {
  try {
    return execFileSync('git', ['diff', `main...${branchName}`], {
      cwd: PROJECT_ROOT,
      encoding: 'utf8',
    });
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------------------
// npm check
// ---------------------------------------------------------------------------

/**
 * Runs `npm run check` in the given directory.
 * Returns success flag and combined output.
 */
export function runNpmCheck(cwd: string): { success: boolean; output: string } {
  try {
    const output = execFileSync('npm', ['run', 'check'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { success: true, output };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string };
    const output = [e.stdout ?? '', e.stderr ?? ''].join('\n').trim();
    return { success: false, output };
  }
}
