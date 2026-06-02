// scripts/harness/suggest.ts — KG-assisted feature suggestion entry point
//
// Usage: npx tsx scripts/harness/suggest.ts
//
// Analyzes KG state + game overview + trajectory history, proposes 3 features,
// collects a human selection, writes a trajectory JSONL entry, and optionally
// invokes the harness pipeline.

import { createInterface } from 'readline';
import { execFileSync } from 'child_process';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { HARNESS_CONFIG, PROJECT_ROOT } from './config.ts';
import { runClaude } from './utils.ts';
import {
  type ProposalEntry,
  type Candidate,
  type KGSnapshot,
  type AppContext,
  appendTrajectoryEntry,
  getTrajectoryPath,
  readTrajectoryHistory,
  readOutcomeHistory,
} from './trajectory.ts';
import { buildPersonalizationContext } from './personalization.ts';
import type { ScriptKGNode } from '../shared/types.ts';
import type { WeeklyRollup } from '../analytics/types.ts';
import {
  fetchKGNodes,
  fetchGameOverview as fetchGameOverviewRaw,
  fetchLoreProfile,
} from '../shared/bridge-client.ts';

// ---------------------------------------------------------------------------
// Analytics rollup loader
// ---------------------------------------------------------------------------

/**
 * Loads the two most recent weekly rollup files from runs/analytics/.
 * Returns [current, previous] — either or both may be null if files don't exist.
 */
function loadRecentRollups(): [WeeklyRollup | null, WeeklyRollup | null] {
  const analyticsDir = HARNESS_CONFIG.paths.analyticsDir;
  if (!existsSync(analyticsDir)) return [null, null];

  const files = readdirSync(analyticsDir)
    .filter((f) => f.endsWith('-weekly.json'))
    .sort()
    .reverse(); // newest first

  const load = (filename: string): WeeklyRollup | null => {
    try {
      const raw = readFileSync(join(analyticsDir, filename), 'utf8');
      return JSON.parse(raw) as WeeklyRollup;
    } catch {
      return null;
    }
  };

  const current = files[0] ? load(files[0]) : null;
  const previous = files[1] ? load(files[1]) : null;
  return [current, previous];
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DIVIDER = '='.repeat(60);

// ---------------------------------------------------------------------------
// Bridge adapters (thin wrappers over shared bridge client)
// ---------------------------------------------------------------------------

async function fetchKGSnapshot(): Promise<{ snapshot: KGSnapshot; rawNodes: ScriptKGNode[] }> {
  const nodes = await fetchKGNodes();
  const snapshot: KGSnapshot = {
    values: nodes.filter((n) => n.type === 'value').map((n) => ({ id: n.id, label: n.label, confidence: n.confidence })),
    goals: nodes.filter((n) => n.type === 'goal').map((n) => ({ id: n.id, label: n.label, confidence: n.confidence })),
    patterns: nodes.filter((n) => n.type === 'pattern').map((n) => ({ id: n.id, label: n.label, confidence: n.confidence })),
  };
  return { snapshot, rawNodes: nodes };
}

interface GameOverviewForSuggest {
  active_quests?: number;
  neglected_seasons?: string[];
  recent_completions?: number;
  days_since_synthesis?: number;
}

async function fetchAppContext(): Promise<AppContext> {
  const data = await fetchGameOverviewRaw<GameOverviewForSuggest>();
  if (!data) return { active_quests: 0, neglected_seasons: [], recent_completions: 0, days_since_synthesis: 0 };
  return {
    active_quests: Number(data.active_quests ?? 0),
    neglected_seasons: data.neglected_seasons ?? [],
    recent_completions: Number(data.recent_completions ?? 0),
    days_since_synthesis: Number(data.days_since_synthesis ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Candidate generation
// ---------------------------------------------------------------------------

function buildSuggestionPrompt(
  kg: KGSnapshot,
  app: AppContext,
  history: ProposalEntry[],
  personalizationSection?: string,
): string {
  const rejected = history
    .filter((e) => e.human_action === 'rejected' || e.human_action === 'skip')
    .flatMap((e) => e.candidates.map((c) => `- "${c.title}" (${e.human_action})`));

  const rejectedSection = rejected.length > 0
    ? `\n## Recently Rejected / Skipped Ideas\n${rejected.join('\n')}\n`
    : '';

  return `You are an expert product advisor for "Earth Online", a gamified life management app.

## Knowledge Graph — Confirmed Values
${kg.values.map((v) => `- ${v.label} (confidence: ${v.confidence})`).join('\n') || '(none)'}

## Knowledge Graph — Goals
${kg.goals.map((g) => `- ${g.label} (confidence: ${g.confidence})`).join('\n') || '(none)'}

## Knowledge Graph — Patterns
${kg.patterns.map((p) => `- ${p.label} (confidence: ${p.confidence})`).join('\n') || '(none)'}

## Current App State
- Active quests: ${app.active_quests}
- Neglected seasons: ${app.neglected_seasons.join(', ') || 'none'}
- Recent completions (7d): ${app.recent_completions}
- Days since last synthesis: ${app.days_since_synthesis}
${rejectedSection}${personalizationSection ?? ''}
## Instructions

Analyze the KG values, goals, and patterns for unmet needs. Cross-reference the game state for neglected areas or stalled quests. Do NOT re-propose recently rejected or skipped ideas listed above.

Output EXACTLY 3 feature proposals as a JSON array. Each proposal must have:
- "title": concise feature title (string)
- "rationale": 1-2 sentence explanation of why this feature matters (string)
- "kg_evidence": array of KG node labels that support this proposal (string[])
- "category": exactly one of "incremental", "gap-filling", or "ambitious"

One proposal must be "incremental" (small improvement), one "gap-filling" (addresses a neglected area), and one "ambitious" (high-impact stretch feature).

Respond with ONLY the JSON array, no markdown fences, no commentary.`;
}

function parseAndValidateCandidates(raw: string): Candidate[] {
  // Try to extract a JSON array from the response (handle markdown fences)
  let jsonStr = raw.trim();
  const fenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) {
    jsonStr = fenceMatch[1].trim();
  }

  // Also try to find array boundaries if there's surrounding text
  const arrayMatch = jsonStr.match(/\[[\s\S]*\]/);
  if (arrayMatch) {
    jsonStr = arrayMatch[0];
  }

  const parsed: unknown = JSON.parse(jsonStr);
  if (!Array.isArray(parsed)) {
    throw new Error('Expected JSON array from Claude');
  }

  const validCategories = new Set(['incremental', 'gap-filling', 'ambitious']);

  const candidates = (parsed as Record<string, unknown>[])
    .filter((item) => {
      return (
        typeof item.title === 'string' &&
        typeof item.rationale === 'string' &&
        Array.isArray(item.kg_evidence) &&
        (item.kg_evidence as unknown[]).every((e) => typeof e === 'string') &&
        typeof item.category === 'string' &&
        validCategories.has(item.category as string)
      );
    })
    .slice(0, 3)
    .map((item) => ({
      title: item.title as string,
      rationale: item.rationale as string,
      kg_evidence: item.kg_evidence as string[],
      category: item.category as Candidate['category'],
    }));

  return candidates;
}

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

function displayCandidates(candidates: Candidate[]): void {
  console.log('');
  console.log(DIVIDER);
  console.log('FEATURE SUGGESTIONS');
  console.log(DIVIDER);

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    console.log(`\n  [${i + 1}] ${c.title}  (${c.category})`);
    console.log(`      ${c.rationale}`);
    console.log(`      Evidence: ${c.kg_evidence.join(', ')}`);
  }

  console.log('');
  console.log(DIVIDER);
  console.log('Actions:');
  console.log('  [1-3]      Pick a candidate');
  console.log('  [e1-e3]    Edit title/rationale before accepting');
  console.log('  [s]        Skip all (no action)');
  console.log('  [r]        Reject all (with reason)');
  console.log(DIVIDER);
}

// ---------------------------------------------------------------------------
// Readline helpers
// ---------------------------------------------------------------------------

function prompt(rl: ReturnType<typeof createInterface>, question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer.trim()));
  });
}

// ---------------------------------------------------------------------------
// Trajectory + pipeline invocation
// ---------------------------------------------------------------------------

function writeProposalEntry(
  trajDir: string,
  kg: KGSnapshot,
  app: AppContext,
  candidates: Candidate[],
  action: ProposalEntry['human_action'],
  chosenIdx: number | null,
  humanEdit: string | null,
  rejectionReason: string | null,
): string {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const trajPath = getTrajectoryPath(trajDir, dateStr);

  const entry: ProposalEntry = {
    id: `proposal-${now.toISOString().replace(/[:.]/g, '-')}`,
    timestamp: now.toISOString(),
    type: 'proposal',
    kg_snapshot: kg,
    app_context: app,
    candidates,
    human_action: action,
    chosen_idx: chosenIdx,
    human_edit: humanEdit,
    rejection_reason: rejectionReason,
  };

  appendTrajectoryEntry(trajPath, entry);
  return trajPath;
}

function invokePipeline(promptText: string, trajectoryPath: string): void {
  console.log(`\nInvoking pipeline with: "${promptText}"`);
  console.log(`Trajectory: ${trajectoryPath}`);
  console.log('');

  execFileSync(
    'npx',
    ['tsx', 'scripts/harness/run.ts', promptText, '--trajectory', trajectoryPath],
    { cwd: PROJECT_ROOT, stdio: 'inherit' },
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  console.log(DIVIDER);
  console.log('HARNESS SUGGESTOR');
  console.log(DIVIDER);

  // 1. Fetch KG state
  console.log('\nFetching KG state...');
  const { snapshot: kg, rawNodes: kgNodes } = await fetchKGSnapshot();
  console.log(`  Values: ${kg.values.length}, Goals: ${kg.goals.length}, Patterns: ${kg.patterns.length}`);

  // 2. Fetch game overview
  console.log('Fetching game overview...');
  const app = await fetchAppContext();
  console.log(`  Active quests: ${app.active_quests}, Neglected seasons: ${app.neglected_seasons.length}`);

  // 3. Load trajectory history
  const trajDir = HARNESS_CONFIG.paths.trajectoriesDir;
  console.log('Loading trajectory history...');
  const history = readTrajectoryHistory(trajDir, 30);
  console.log(`  Past proposals: ${history.length}`);

  // 3b. Build personalization context
  const loreProfile = await fetchLoreProfile();
  const proposals = history;
  const outcomes = readOutcomeHistory(trajDir, 30);
  console.log(`  Past outcomes: ${outcomes.length}`);

  // Load analytics rollups for neglected-area detection
  const [currentRollup, previousRollup] = loadRecentRollups();
  if (currentRollup) {
    console.log(`  Analytics: loaded rollup for ${currentRollup.weekStart}`);
  }

  const personalization = buildPersonalizationContext(
    kgNodes,
    proposals,
    outcomes,
    currentRollup,
    previousRollup,
    loreProfile,
  );

  const personalizationSection = [
    `\n## Personalization`,
    personalization.activeValues.length > 0 ? `- Core values: ${personalization.activeValues.join(', ')}` : '',
    personalization.activeGoals.length > 0 ? `- Active goals: ${personalization.activeGoals.join(', ')}` : '',
    personalization.neglectedAreas.length > 0 ? `- Neglected areas: ${personalization.neglectedAreas.join(', ')}` : '',
    personalization.preferredCategories.length > 0
      ? `- Preferred suggestion types: ${personalization.preferredCategories.filter(c => c.acceptRate > 0.5).map(c => c.category).join(', ') || 'no strong preference yet'}`
      : '',
    personalization.recentRejections.length > 0
      ? `- Recently rejected (avoid similar): ${personalization.recentRejections.slice(0, 5).join(', ')}`
      : '',
    `- Narrative tone: ${personalization.preferredTone}`,
  ].filter(Boolean).join('\n');

  // 4. Generate candidates via Claude
  const suggestionPrompt = buildSuggestionPrompt(kg, app, history, personalizationSection);

  console.log(`\nGenerating suggestions (model: ${HARNESS_CONFIG.models.suggestor})...`);
  const result = await runClaude(suggestionPrompt, {
    model: HARNESS_CONFIG.models.suggestor,
    cwd: PROJECT_ROOT,
    timeoutMs: 120_000,
  });

  if (result.exitCode !== 0) {
    console.error('Claude exited with non-zero status.');
    console.error(result.stderr);
    process.exit(1);
  }

  // 5. Parse and validate
  let candidates: Candidate[];
  try {
    candidates = parseAndValidateCandidates(result.stdout);
  } catch (err) {
    console.error('Failed to parse candidates from Claude response:');
    console.error(err instanceof Error ? err.message : String(err));
    console.error('\nRaw response:');
    console.error(result.stdout.slice(0, 2000));
    process.exit(1);
  }

  if (candidates.length === 0) {
    console.error('No valid candidates produced. Exiting.');
    process.exit(1);
  }

  // 6. Display candidates
  displayCandidates(candidates);

  // 7. Interactive selection
  const rl = createInterface({ input: process.stdin, output: process.stdout });

  try {
    const answer = await prompt(rl, 'Your choice: ');

    // --- Pick [1-3] ---
    const pickMatch = answer.match(/^([1-3])$/);
    if (pickMatch) {
      const idx = parseInt(pickMatch[1], 10) - 1;
      const chosen = candidates[idx];
      console.log(`\nChosen: "${chosen.title}"`);

      const trajPath = writeProposalEntry(
        trajDir, kg, app, candidates, 'chosen', idx, null, null,
      );
      rl.close();
      invokePipeline(chosen.title + ': ' + chosen.rationale, trajPath);
      return;
    }

    // --- Edit [e1-e3] ---
    const editMatch = answer.match(/^e([1-3])$/i);
    if (editMatch) {
      const idx = parseInt(editMatch[1], 10) - 1;
      const chosen = candidates[idx];

      const newTitle = await prompt(rl, `  Edit title [${chosen.title}]: `);
      const newRationale = await prompt(rl, `  Edit rationale [${chosen.rationale}]: `);

      const finalTitle = newTitle || chosen.title;
      const finalRationale = newRationale || chosen.rationale;
      const editDescription = `title: "${finalTitle}", rationale: "${finalRationale}"`;

      console.log(`\nChosen (edited): "${finalTitle}"`);

      const trajPath = writeProposalEntry(
        trajDir, kg, app, candidates, 'modified', idx, editDescription, null,
      );
      rl.close();
      invokePipeline(finalTitle + ': ' + finalRationale, trajPath);
      return;
    }

    // --- Skip [s] ---
    if (answer.toLowerCase() === 's') {
      console.log('\nSkipping all candidates.');
      writeProposalEntry(trajDir, kg, app, candidates, 'skip', null, null, null);
      rl.close();
      return;
    }

    // --- Reject [r] ---
    if (answer.toLowerCase() === 'r') {
      const reason = await prompt(rl, '  Rejection reason: ');
      console.log('\nRejecting all candidates.');
      writeProposalEntry(trajDir, kg, app, candidates, 'rejected', null, null, reason || null);
      rl.close();
      return;
    }

    // --- Invalid input ---
    console.log(`\nUnrecognized input: "${answer}". Exiting without action.`);
    rl.close();
  } catch {
    rl.close();
    throw new Error('Interactive selection failed');
  }
}

main().catch((err: unknown) => {
  console.error('Unexpected suggestor error:', err);
  process.exit(1);
});
