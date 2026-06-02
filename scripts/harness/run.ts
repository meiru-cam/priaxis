// scripts/harness/run.ts — CLI entry point
//
// Usage: npx tsx scripts/harness/run.ts "<feature request>"

import { writeFileSync, readFileSync } from 'fs';
import { join, basename } from 'path';
import { createInterface } from 'readline';
import { HARNESS_CONFIG } from './config.ts';
import { createRunDir, writeRunFile, removeWorktree, readFileSafe } from './utils.ts';
import { runPlanner } from './planner.ts';
import { runGenerator } from './generator.ts';
import { runEvaluator } from './evaluator.ts';
import { type OutcomeEntry, type ProposalEntry, appendTrajectoryEntry } from './trajectory.ts';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Verdict = 'pending' | 'planner_failed' | 'PASS' | 'FAIL';

interface StageEntry {
  stage: string;
  round?: number;
  result: string;
  model?: string;
  durationMs?: number;
}

interface RunLog {
  runId: string;
  prompt: string;
  startedAt: string;
  stages: StageEntry[];
  totalDurationMs: number;
  verdict: Verdict;
  rounds: number;
}

// ---------------------------------------------------------------------------
// Run-log helpers
// ---------------------------------------------------------------------------

function updateRunLog(runDir: string, updates: Partial<RunLog>): void {
  const logPath = join(runDir, 'run-log.json');
  let log: RunLog = JSON.parse(readFileSync(logPath, 'utf8')) as RunLog;
  log = { ...log, ...updates };
  writeFileSync(logPath, JSON.stringify(log, null, 2), 'utf8');
}

// ---------------------------------------------------------------------------
// Failure report builder
// ---------------------------------------------------------------------------

function generateFailureReport(
  runDir: string,
  branchName: string,
  worktreePath: string,
): void {
  const runId = basename(runDir);
  const maxRounds = HARNESS_CONFIG.limits.maxEvalRounds;

  const prompt = readFileSafe(join(runDir, 'prompt.txt')) || '(prompt not found)';

  const roundSections: string[] = [];

  for (let r = 1; r <= maxRounds; r++) {
    const evaluation = readFileSafe(join(runDir, `evaluation-r${r}.md`));
    const feedback = readFileSafe(join(runDir, `feedback-round-${r}.md`));

    if (!evaluation && !feedback) break;

    roundSections.push(
      `### Round ${r} (${HARNESS_CONFIG.models.generator})`,
      '',
      `**Evaluation:**`,
      '',
      evaluation || '(no evaluation found)',
      '',
      `**Feedback:**`,
      '',
      feedback || '(no feedback found)',
    );
  }

  const report = [
    '# Failure Report',
    '',
    '## Original Prompt',
    '',
    prompt,
    '',
    '## Round History',
    '',
    ...roundSections,
    '',
    '## Preserved Work',
    '',
    `- Branch: \`${branchName}\``,
    `- Worktree: \`${worktreePath}\``,
    '',
    '## Suggested Next Steps',
    '',
    '- Review the branch manually',
    '- Decompose into smaller requests',
    '- Or: merge partial work',
  ].join('\n');

  writeRunFile(runDir, 'failure-report.md', report);
}

// ---------------------------------------------------------------------------
// Console helpers
// ---------------------------------------------------------------------------

const DIVIDER = '='.repeat(60);

function printHeader(): void {
  console.log(DIVIDER);
  console.log('HARNESS PIPELINE');
  console.log(DIVIDER);
}

function printSection(label: string): void {
  console.log(`\n${label}`);
}

// ---------------------------------------------------------------------------
// Main orchestrator
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  // 1. Parse CLI args
  const args = process.argv.slice(2);

  // Extract --trajectory flag
  let trajectoryPath: string | undefined;
  const trajIdx = args.indexOf('--trajectory');
  if (trajIdx !== -1 && args[trajIdx + 1]) {
    trajectoryPath = args[trajIdx + 1];
    args.splice(trajIdx, 2);
  }

  const prompt = args[0];

  if (!prompt || prompt.trim() === '') {
    console.error('Usage: npx tsx scripts/harness/run.ts "<feature request>" [--trajectory <path>]');
    console.error('');
    console.error('Example:');
    console.error('  npx tsx scripts/harness/run.ts "Add a dark mode toggle to the settings page"');
    process.exit(1);
  }

  const startedAt = new Date().toISOString();
  const pipelineStart = Date.now();

  printHeader();
  console.log(`Prompt: ${prompt}`);
  if (trajectoryPath) {
    console.log(`Trajectory: ${trajectoryPath}`);
  }

  // 2. Create timestamped run directory
  const runDir = createRunDir(HARNESS_CONFIG.paths.runsDir);
  const runId = basename(runDir);
  console.log(`\nRun directory: runs/${runId}`);

  // 3. Write prompt to prompt.txt
  writeRunFile(runDir, 'prompt.txt', prompt);

  // 4. Initialize run-log.json
  const initialLog: RunLog = {
    runId,
    prompt,
    startedAt,
    stages: [],
    totalDurationMs: 0,
    verdict: 'pending',
    rounds: 0,
  };
  writeFileSync(join(runDir, 'run-log.json'), JSON.stringify(initialLog, null, 2), 'utf8');

  // -------------------------------------------------------------------------
  // Stage 1: Planner
  // -------------------------------------------------------------------------
  const plannerModel = HARNESS_CONFIG.models.planner;
  printSection(`--- STAGE 1: PLANNER (${plannerModel}) ---`);

  // If invoked via suggest.ts with --trajectory, extract KG context for the planner
  let kgContext: string | undefined;
  if (trajectoryPath) {
    kgContext = extractKGContextFromTrajectory(trajectoryPath);
  }

  const plannerResult = await runPlanner(runDir, kgContext);

  if (!plannerResult.success) {
    console.error('\nPlanner failed. Check runs/' + runId + '/planner-error.md for details.');
    updateRunLog(runDir, {
      verdict: 'planner_failed',
      totalDurationMs: Date.now() - pipelineStart,
      stages: [{ stage: 'planner', result: 'failed' }],
    });
    await appendOutcome(trajectoryPath, runId, 'FAIL', 0, null);
    process.exit(1);
  }

  console.log(`Spec written to: ${plannerResult.specPath}`);
  updateRunLog(runDir, {
    stages: [{ stage: 'planner', result: 'success' }],
  });

  // -------------------------------------------------------------------------
  // Stage 2–3: Generator ↔ Evaluator loop
  // -------------------------------------------------------------------------
  const maxRounds = HARNESS_CONFIG.limits.maxEvalRounds;
  let feedback: string | undefined;
  let lastBranchName = '';
  let lastWorktreePath = '';
  let lastCodeQualityScore = 0;

  // Parse affected routes from spec for targeted browser evaluation
  const affectedRoutes = parseAffectedRoutes(runDir);

  for (let round = 1; round <= maxRounds; round++) {
    printSection(`--- ROUND ${round}/${maxRounds} (Generator: ${HARNESS_CONFIG.models.generator}) ---`);

    // Generator
    const genResult = await runGenerator(runDir, round, feedback);
    lastBranchName = genResult.branchName;
    lastWorktreePath = genResult.worktreePath;

    if (!genResult.success) {
      console.warn(`  Generator exited non-zero for round ${round}.`);
    }

    // Evaluator
    printSection(`--- EVALUATOR (Round ${round}) ---`);

    const evalResult = await runEvaluator(runDir, genResult.branchName, round, genResult.worktreePath, affectedRoutes);

    // Update run log with this round's stages
    const currentLog: RunLog = JSON.parse(
      readFileSync(join(runDir, 'run-log.json'), 'utf8'),
    ) as RunLog;

    currentLog.stages.push(
      { stage: `generator-r${round}`, round, result: genResult.success ? 'success' : 'failed' },
      { stage: `evaluator-r${round}`, round, result: evalResult.passed ? 'PASS' : 'FAIL' },
    );
    currentLog.rounds = round;
    writeFileSync(join(runDir, 'run-log.json'), JSON.stringify(currentLog, null, 2), 'utf8');

    lastCodeQualityScore = evalResult.codeQualityScore;

    if (evalResult.passed) {
      // SUCCESS
      updateRunLog(runDir, {
        verdict: 'PASS',
        totalDurationMs: Date.now() - pipelineStart,
      });

      console.log('');
      console.log(DIVIDER);
      console.log(`PIPELINE PASSED (Round ${round})`);
      console.log(DIVIDER);
      console.log(`Branch: ${genResult.branchName}`);
      console.log(`To merge: git merge ${genResult.branchName}`);

      const satisfaction = await askSatisfaction();
      const valueAlignment = computeValueAlignment(runDir, trajectoryPath);
      await appendOutcome(trajectoryPath, runId, 'PASS', round, satisfaction, lastCodeQualityScore, valueAlignment);

      return;
    }

    // FAIL — save feedback
    writeRunFile(runDir, `feedback-round-${round}.md`, evalResult.feedback);
    console.log(`  Evaluation: FAIL`);
    feedback = evalResult.feedback;

    // Clean up failed worktree unless this is the last round
    if (round < maxRounds) {
      console.log(`  Cleaning up worktree from round ${round}...`);
      removeWorktree(genResult.worktreePath);
    }
  }

  // -------------------------------------------------------------------------
  // All rounds exhausted → FAIL
  // -------------------------------------------------------------------------
  generateFailureReport(runDir, lastBranchName, lastWorktreePath);

  updateRunLog(runDir, {
    verdict: 'FAIL',
    totalDurationMs: Date.now() - pipelineStart,
  });

  console.log('');
  console.log(DIVIDER);
  console.log(`PIPELINE FAILED (all ${maxRounds} rounds exhausted)`);
  console.log(DIVIDER);
  console.log(`Failure report: runs/${runId}/failure-report.md`);
  console.log(`Preserved branch: ${lastBranchName}`);
  console.log(`Preserved worktree: ${lastWorktreePath}`);

  const satisfaction = await askSatisfaction();
  const valueAlignment = computeValueAlignment(runDir, trajectoryPath);
  await appendOutcome(trajectoryPath, runId, 'FAIL', maxRounds, satisfaction, lastCodeQualityScore, valueAlignment);

  process.exit(1);
}

// ---------------------------------------------------------------------------
// Affected routes parser
// ---------------------------------------------------------------------------

/**
 * Parses the spec for affected file paths and maps them to known app routes.
 * Falls back to empty array (browser evaluator defaults to all SMOKE_ROUTES).
 */
function parseAffectedRoutes(runDir: string): string[] {
  const spec = readFileSafe(join(runDir, 'spec.md'));
  if (!spec) return [];

  const match = spec.match(/## Affected Files\s*\n([\s\S]*?)(?:\n## |$)/i);
  if (!match) return [];

  const lines = match[1].trim().split('\n');
  const routes: Set<string> = new Set();

  const routeMap: Record<string, string> = {
    daily: '/daily',
    quest: '/quest',
    season: '/season',
    weekly: '/weekly',
    rewards: '/rewards',
    reflection: '/reflection',
    kg: '/kg',
    council: '/council',
  };

  for (const line of lines) {
    const lower = line.toLowerCase();
    for (const [pattern, route] of Object.entries(routeMap)) {
      if (lower.includes(pattern)) {
        routes.add(route);
      }
    }
  }

  return [...routes];
}

// ---------------------------------------------------------------------------
// KG context extraction
// ---------------------------------------------------------------------------

/**
 * Reads the trajectory file and extracts KG snapshot as a formatted string
 * for the planner to use as context.
 */
function extractKGContextFromTrajectory(trajectoryPath: string): string | undefined {
  try {
    const content = readFileSafe(trajectoryPath);
    if (!content) return undefined;

    // Find the last proposal entry in the file
    const lines = content.trim().split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        const entry = JSON.parse(lines[i]) as ProposalEntry;
        if (entry.type !== 'proposal') continue;

        const { kg_snapshot } = entry;
        const sections: string[] = [];

        if (kg_snapshot.values.length > 0) {
          sections.push('## Values');
          for (const v of kg_snapshot.values) {
            sections.push(`- ${v.label} (confidence: ${v.confidence})`);
          }
        }
        if (kg_snapshot.goals.length > 0) {
          sections.push('## Goals');
          for (const g of kg_snapshot.goals) {
            sections.push(`- ${g.label} (confidence: ${g.confidence})`);
          }
        }
        if (kg_snapshot.patterns.length > 0) {
          sections.push('## Patterns');
          for (const p of kg_snapshot.patterns) {
            sections.push(`- ${p.label} (confidence: ${p.confidence})`);
          }
        }

        return sections.length > 0 ? sections.join('\n') : undefined;
      } catch {
        continue;
      }
    }
  } catch {
    // Trajectory file unreadable — proceed without KG context
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Value alignment scoring
// ---------------------------------------------------------------------------

/**
 * Computes how well the spec aligns with KG values (0-1).
 * Checks how many KG node labels appear in the spec text.
 */
function computeValueAlignment(runDir: string, trajectoryPath: string | undefined): number {
  if (!trajectoryPath) return 0;

  const spec = readFileSafe(join(runDir, 'spec.md')).toLowerCase();
  if (!spec) return 0;

  const kgContext = extractKGContextFromTrajectory(trajectoryPath);
  if (!kgContext) return 0;

  // Extract labels from KG context (lines like "- Label (confidence: 0.8)")
  const labelMatches = kgContext.matchAll(/^- (.+?) \(confidence:/gm);
  const labels = [...labelMatches].map((m) => m[1].toLowerCase());

  if (labels.length === 0) return 0;

  const matched = labels.filter((label) => spec.includes(label)).length;
  return Math.round((matched / labels.length) * 100) / 100;
}

// ---------------------------------------------------------------------------
// Satisfaction prompt
// ---------------------------------------------------------------------------

async function askSatisfaction(): Promise<number | null> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question('\nSatisfaction (1-5, Enter to skip): ', (answer: string) => {
      rl.close();
      const val = parseInt(answer.trim(), 10);
      resolve(val >= 1 && val <= 5 ? val : null);
    });
  });
}

// ---------------------------------------------------------------------------
// Trajectory outcome
// ---------------------------------------------------------------------------

async function appendOutcome(
  trajectoryPath: string | undefined,
  runId: string,
  verdict: 'PASS' | 'FAIL',
  rounds: number,
  satisfaction: number | null,
  codeQualityScore = 0,
  valueAlignment = 0,
): Promise<void> {
  if (!trajectoryPath) return;

  const entry: OutcomeEntry = {
    id: `traj-${Date.now()}`,
    type: 'outcome',
    run_id: runId,
    verdict,
    rounds,
    reward_components: {
      implementation_success: verdict === 'PASS' ? 1 : 0,
      rounds_needed: rounds,
      code_quality_score: codeQualityScore,
      value_alignment: valueAlignment,
      user_satisfaction: satisfaction,
      retention_7d: null,
    },
  };

  try {
    appendTrajectoryEntry(trajectoryPath, entry);
    console.log('Trajectory outcome recorded.');
  } catch {
    console.warn('Failed to write trajectory outcome.');
  }
}

main().catch((err) => {
  console.error('Unexpected harness error:', err);
  process.exit(1);
});
