// scripts/harness/evaluator.ts

/**
 * Evaluator stage — reviews the Generator's implementation against the spec.
 * Input:  runs/<id>/spec.md + git diff + check output
 * Output: runs/<id>/evaluation-r{round}.md (+ optional visual-evaluation-r{round}.md)
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { HARNESS_CONFIG, PROJECT_ROOT } from './config.ts';
import { runClaude, writeRunFile, getGitDiff, readFileSafe } from './utils.ts';
import { runBrowserEvaluator, type BrowserEvalResult } from './browser-evaluator.ts';

export interface EvaluatorResult {
  passed: boolean;
  feedback: string;
  evaluationPath: string;
  /** 0-1 score derived from evaluator criteria checkboxes */
  codeQualityScore: number;
  browserEvalResult?: BrowserEvalResult;
}

// ---------------------------------------------------------------------------
// Code Evaluator
// ---------------------------------------------------------------------------

/**
 * Evaluates the Generator's implementation against the spec using Claude.
 * Returns the evaluation file path and parsed verdict/feedback.
 */
async function runCodeEvaluator(
  runDir: string,
  branchName: string,
  round: number,
): Promise<{ passed: boolean; feedback: string; evaluationPath: string; codeQualityScore: number }> {
  const model = HARNESS_CONFIG.models.codeEvaluator;

  // 1. Read spec.md
  const specPath = join(runDir, 'spec.md');
  let spec: string;
  try {
    spec = readFileSync(specPath, 'utf8').trim();
  } catch {
    spec = '(spec.md not found)';
  }

  // 2. Get git diff
  const diff = getGitDiff(branchName);

  // 3. Read check output
  const checkOutput = readFileSafe(join(runDir, `check-output-r${round}.txt`));

  // 4. Build Claude prompt
  const prompt = buildCodeEvalPrompt({ spec, diff, checkOutput, round });

  // 5. Invoke Claude (opus, effort = high, 300 s)
  const result = await runClaude(prompt, {
    model,
    effort: HARNESS_CONFIG.effort.codeEvaluator,
    cwd: PROJECT_ROOT,
    timeoutMs: 300_000,
  });

  // 6. Parse verdict and quality score
  const passed = /## Verdict:\s*PASS/i.test(result.stdout);
  const codeQualityScore = extractCodeQualityScore(result.stdout);

  // 7. Extract feedback section
  const feedback = extractFeedback(result.stdout);

  // 8. Write evaluation file
  const evaluationPath = writeRunFile(
    runDir,
    `evaluation-r${round}.md`,
    result.stdout || '(no output from evaluator)',
  );

  return { passed, feedback, evaluationPath, codeQualityScore };
}

// ---------------------------------------------------------------------------
// Orchestrator
// ---------------------------------------------------------------------------

/**
 * Run code evaluator, then browser evaluator if code passes.
 * Code evaluation gates browser evaluation (no wasted browser boot on code failure).
 * Combined feedback from both evaluators goes to Generator on retry.
 */
export async function runEvaluator(
  runDir: string,
  branchName: string,
  round: number,
  worktreePath: string,
  affectedRoutes?: string[],
): Promise<EvaluatorResult> {
  // 1. Run code evaluator (required)
  const codeEval = await runCodeEvaluator(runDir, branchName, round);

  // 2. If code fails, skip browser evaluator entirely
  if (!codeEval.passed) {
    return {
      passed: false,
      feedback: codeEval.feedback,
      evaluationPath: codeEval.evaluationPath,
      codeQualityScore: codeEval.codeQualityScore,
    };
  }

  // 3. Run browser evaluator (code passed — safe to boot browser)
  let browserEvalResult: BrowserEvalResult | undefined;
  let combinedFeedback = codeEval.feedback;

  try {
    const spec = readFileSafe(join(runDir, 'spec.md'));
    browserEvalResult = await runBrowserEvaluator(runDir, worktreePath, affectedRoutes ?? [], spec);

    // Browser pass = smoke tests pass AND visual verdict pass
    const browserPassed = browserEvalResult.smokeTestsPassed
      && browserEvalResult.visualVerdict === 'PASS';

    if (!browserPassed) {
      const browserFeedback: string[] = [];

      if (!browserEvalResult.smokeTestsPassed) {
        browserFeedback.push(
          '## Browser Smoke Tests FAILED',
          `Failed routes: ${browserEvalResult.failedRoutes.join(', ')}`,
          `Console errors:\n${browserEvalResult.consoleErrors.join('\n')}`,
        );
      }

      if (!browserEvalResult.e2ePassed && browserEvalResult.e2eError) {
        browserFeedback.push(
          '## E2E Integration Test FAILED',
          browserEvalResult.e2eError,
        );
      }

      if (!browserEvalResult.functionalPassed) {
        browserFeedback.push(
          '## Functional Checks FAILED',
          browserEvalResult.functionalErrors.join('\n'),
        );
      }

      if (browserEvalResult.visualVerdict === 'FAIL') {
        browserFeedback.push(
          '## Visual Evaluation FAILED',
          browserEvalResult.visualFeedback,
        );
      }

      combinedFeedback = [
        codeEval.feedback,
        '',
        '---',
        '## Browser Evaluation Feedback',
        '',
        ...browserFeedback,
      ].join('\n');

      return {
        passed: false,
        feedback: combinedFeedback,
        evaluationPath: codeEval.evaluationPath,
        codeQualityScore: codeEval.codeQualityScore,
        browserEvalResult,
      };
    }
  } catch (err) {
    // Browser evaluator crashed — treat as advisory warning, don't block pipeline
    const errMsg = err instanceof Error ? err.message : String(err);
    combinedFeedback = [
      codeEval.feedback,
      '',
      '---',
      '## Browser Evaluation (skipped due to error)',
      errMsg,
    ].join('\n');
  }

  return {
    passed: true,
    feedback: combinedFeedback,
    evaluationPath: codeEval.evaluationPath,
    codeQualityScore: codeEval.codeQualityScore,
    browserEvalResult,
  };
}

// ---------------------------------------------------------------------------
// Prompt builders
// ---------------------------------------------------------------------------

function buildCodeEvalPrompt({
  spec,
  diff,
  checkOutput,
  round,
}: {
  spec: string;
  diff: string;
  checkOutput: string;
  round: number;
}): string {
  return [
    `You are the Code Evaluator stage of an automated development harness. Review the ` +
      `implementation below against the provided spec and produce a structured evaluation.`,
    '',
    '---',
    '## Spec',
    '',
    spec,
    '',
    '---',
    '## Git Diff (main...branch)',
    '```diff',
    diff || '(no diff — branch may be identical to main)',
    '```',
    '',
    '---',
    '## npm run check output',
    '```',
    checkOutput || '(no check output found)',
    '```',
    '',
    '---',
    '## Evaluation Rubric',
    '',
    '- Acceptance criteria met (40%)',
    '- Tests pass (20%)',
    '- No regressions (15%)',
    '- Code quality (15%)',
    '- No new lint warnings (10%)',
    '',
    '---',
    '## Required Output Format',
    '',
    `Respond using EXACTLY this format (replace placeholders):`,
    '',
    `# Code Evaluation — Round ${round}`,
    '## Verdict: PASS | FAIL',
    '## Criteria',
    '- [x|_] Acceptance criteria: <detail>',
    '- [x|_] Tests pass: <detail>',
    '- [x|_] No regressions: <detail>',
    '- [x|_] Code quality: <detail>',
    '- [x|_] No new lint warnings: <detail>',
    '## Feedback',
    '<actionable feedback if FAIL, or "None — implementation looks good." if PASS>',
    '## Files Reviewed',
    '- path/to/file (new|modified, N lines)',
    '',
    'Use `## Verdict: PASS` if the implementation satisfies all acceptance criteria and ' +
      'the build is clean. Use `## Verdict: FAIL` otherwise. Be precise and actionable in feedback.',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Parsers
// ---------------------------------------------------------------------------

/**
 * Parses the criteria checklist and returns a 0-1 quality score.
 * Each `[x]` counts as a pass; `[_]` or missing counts as a fail.
 */
function extractCodeQualityScore(evalOutput: string): number {
  const criteriaSection = evalOutput.match(/## Criteria\s*\n([\s\S]*?)(?:\n## |$)/i);
  if (!criteriaSection) return 0;

  const lines = criteriaSection[1].split('\n').filter((l) => l.trim().startsWith('- ['));
  if (lines.length === 0) return 0;

  const passed = lines.filter((l) => /- \[x\]/i.test(l)).length;
  return Math.round((passed / lines.length) * 100) / 100;
}

/**
 * Extracts the "## Feedback" section from an evaluation response.
 * Falls back to the full stdout if the section cannot be found.
 */
function extractFeedback(evalOutput: string): string {
  const feedbackMatch = evalOutput.match(
    /## Feedback\s*\n([\s\S]*?)(?:\n## [A-Z]|$)/i,
  );
  if (feedbackMatch) {
    return feedbackMatch[1].trim();
  }
  // Fallback: return the full output so the Generator has something to work with
  return evalOutput.trim();
}
