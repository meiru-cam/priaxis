// scripts/harness/planner.ts

/**
 * Planner stage — generates a structured spec from a feature request.
 * Input:  runs/<id>/prompt.txt
 * Output: runs/<id>/spec.md
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { HARNESS_CONFIG, PROJECT_ROOT } from './config.ts';
import { runClaude, writeRunFile } from './utils.ts';

const SPEC_ANCHOR = '# Feature:';

const PLANNER_SYSTEM_PROMPT = `\
You are the Planner stage of an automated development harness. Your job is to \
read a feature request and produce a precise, implementation-ready specification \
that downstream code-generation agents can execute without ambiguity.

Project working directory: ${PROJECT_ROOT}

Steps you MUST follow:
1. Scan the codebase to identify every file that will be created or modified.
2. Produce the spec in the exact format below — no preamble, no closing remarks, \
start your response directly with "# Feature:".

Required output format:

# Feature: <title>

## Goal
<1-2 sentences describing what this feature does and why>

## Affected Files
- path/to/file.tsx (new | modify)

## Acceptance Criteria
1. [ ] <specific, testable criterion>
2. [ ] ...

## UI Expectations
<description of visual/UX changes, or "N/A">

## Non-Goals
- <explicitly excluded scope items>

## Sprint Contract
### Sprint 1: <name>
- Deliverable: ...
- Done when: ...
`;

export async function runPlanner(
  runDir: string,
  kgContext?: string,
): Promise<{ success: boolean; specPath: string }> {
  // 1. Read feature request
  const promptPath = join(runDir, 'prompt.txt');
  const featureRequest = readFileSync(promptPath, 'utf8').trim();

  // 2. Build the Claude prompt
  const kgSection = kgContext
    ? `\n\n---\nKnowledge Graph context (use to produce richer specs):\n${kgContext}`
    : '';

  const userPrompt = `${PLANNER_SYSTEM_PROMPT}${kgSection}

---
Feature request:
${featureRequest}`;

  // 3. Invoke Claude (planner = opus, effort = max)
  const result = await runClaude(userPrompt, {
    model: HARNESS_CONFIG.models.planner,
    effort: HARNESS_CONFIG.effort.planner,
    cwd: PROJECT_ROOT,
    timeoutMs: 300_000,
  });

  // 4. Validate output
  const anchorIdx = result.stdout.indexOf(SPEC_ANCHOR);
  const failed = result.exitCode !== 0 || anchorIdx === -1;

  if (failed) {
    const errorContent = [
      `# Planner Error`,
      ``,
      `**Exit code:** ${result.exitCode}`,
      `**Reason:** ${anchorIdx === -1 ? `stdout did not contain "${SPEC_ANCHOR}"` : 'Claude exited non-zero'}`,
      ``,
      `## stdout`,
      '```',
      result.stdout || '(empty)',
      '```',
      ``,
      `## stderr`,
      '```',
      result.stderr || '(empty)',
      '```',
    ].join('\n');

    writeRunFile(runDir, 'planner-error.md', errorContent);
    return { success: false, specPath: '' };
  }

  // 5. Extract and write spec (everything from "# Feature:" onwards)
  const spec = result.stdout.slice(anchorIdx);
  const specPath = writeRunFile(runDir, 'spec.md', spec);

  return { success: true, specPath };
}
