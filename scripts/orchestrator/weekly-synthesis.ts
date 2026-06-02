// scripts/orchestrator/weekly-synthesis.ts

/**
 * Weekly Synthesis — Agent SDK entry point
 *
 * Reads game state + current KG + Obsidian notes via Claude Agent SDK,
 * then proposes KG updates and writes a synthesis report to Obsidian.
 *
 * Usage:
 *   npx tsx scripts/orchestrator/weekly-synthesis.ts
 *   npx tsx scripts/orchestrator/weekly-synthesis.ts --dry-run
 */

import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { SYNTHESIS_CONFIG } from './config.ts';
import { computeDailySummary, filterEventsByDate } from '../analytics/daily-summary.ts';
import { computeWeeklyRollup } from '../analytics/weekly-rollup.ts';
import { bridgeFetch, fetchGameOverview } from '../shared/bridge-client.ts';
import type { DailySummary } from '../analytics/types.ts';
import type { ScriptGameEvent } from '../shared/types.ts';

interface GameOverviewResponse {
  events?: Record<string, unknown>[];
  worldState?: { epoch?: number; lastEvolutionAt?: string };
  loreProfile?: { worldTheme?: string };
  seasonHistory?: Array<{ id: string; name: string; status: string; completedAt?: string }>;
}

const isDryRun = process.argv.includes('--dry-run');

// ---------------------------------------------------------------------------
// Synthesis prompt
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = `You are a weekly life pattern analyst for the Priaxis life management system.

Your job is to analyze the user's game state (seasons, quests, tasks, habits) alongside their current Knowledge Graph, then:

1. **Detect patterns** — Identify behavioral regularities, emerging values, shifting priorities.
2. **Evaluate existing beliefs** — Check if current KG beliefs are supported or contradicted by recent data.
3. **Propose KG updates** — Suggest new nodes (values, beliefs, patterns, skills, goals) with evidence and confidence scores.
4. **Update confidence** — Increase confidence for reinforced nodes, decrease for contradicted ones.
5. **Detect contradictions** — Flag when actions contradict stated values/beliefs.
6. **Skip rejected nodes** — Never re-propose nodes the user has previously rejected.

## Output Format

Your response MUST contain exactly two sections:

### 1. KG Proposals (JSON)

Output a fenced code block tagged \`json:kg-proposals\` containing proposed nodes and edges:

\`\`\`json:kg-proposals
{
  "nodes": [
    {
      "id": "value-deep-work-1717000000",
      "type": "value",
      "label": "Deep Work",
      "description": "Consistently prioritizes uninterrupted focus blocks for meaningful work",
      "confidence": 0.7,
      "status": "proposed",
      "source": "inferred",
      "linkedEntities": ["quest-123"],
      "tags": ["productivity"]
    }
  ],
  "edges": [
    {
      "id": "edge-supports-1717000000",
      "source": "value-deep-work-1717000000",
      "target": "goal-researcher",
      "type": "supports",
      "weight": 0.8,
      "evidence": "Deep work sessions correlate with research progress"
    }
  ],
  "confidenceUpdates": [
    { "nodeId": "existing-node-id", "newConfidence": 0.85, "reason": "Reinforced by 5 completed tasks this week" }
  ]
}
\`\`\`

### 2. Synthesis Report (Markdown)

After the JSON block, write a human-readable weekly summary including:
- Key patterns observed this week
- Values reinforced or challenged
- Suggested focus areas
- Contradictions or concerns

## Node Types
- \`value\`: Things the user cares about (e.g., "deep work", "health")
- \`belief\`: Assumptions and worldviews (e.g., "I work best in mornings")
- \`pattern\`: Behavioral regularities detected from data (e.g., "completes 3 tasks/weekday")
- \`skill\`: Competencies being developed (e.g., "AI research", "React")
- \`goal\`: High-level life directions (e.g., "become independent researcher")

## Edge Types
- \`supports\`: A reinforces B
- \`contradicts\`: A conflicts with B
- \`requires\`: A depends on B
- \`derived-from\`: A was inferred from B
- \`related-to\`: General association

## Important Rules
- Every proposed node MUST have evidence from the game data.
- Set confidence between 0.3 (weak signal) and 0.8 (strong evidence). Never start above 0.8.
- All new nodes start with status: "proposed" — the user will confirm or reject them.
- For existing nodes, use confidenceUpdates to propose adjustments.
- Generate unique IDs with format: \`{type}-{slug}-{timestamp}\`.
- Be concise. The user reviews these proposals in a UI panel.`;

// ---------------------------------------------------------------------------
// Response parsing
// ---------------------------------------------------------------------------

interface KGProposals {
  nodes?: Array<Record<string, unknown>>;
  edges?: Array<Record<string, unknown>>;
  confidenceUpdates?: Array<{ nodeId: string; newConfidence: number; reason: string }>;
}

/**
 * Extracts the JSON block tagged `json:kg-proposals` from the LLM response.
 * Returns null if no valid block is found.
 */
function parseKGProposals(responseText: string): KGProposals | null {
  // Match ```json:kg-proposals ... ``` block
  const taggedMatch = responseText.match(/```json:kg-proposals\s*\n([\s\S]*?)```/);
  if (taggedMatch) {
    try {
      return JSON.parse(taggedMatch[1].trim());
    } catch (err) {
      console.warn('[synthesis] Found kg-proposals block but failed to parse JSON:', err);
    }
  }

  // Fallback: try any ```json ... ``` block that looks like proposals
  const jsonBlocks = [...responseText.matchAll(/```json\s*\n([\s\S]*?)```/g)];
  for (const match of jsonBlocks) {
    try {
      const parsed = JSON.parse(match[1].trim());
      if (parsed && (Array.isArray(parsed.nodes) || Array.isArray(parsed.edges))) {
        return parsed;
      }
    } catch {
      // try next block
    }
  }

  return null;
}

/**
 * Extracts the synthesis report (everything outside the JSON code block).
 */
function extractReport(responseText: string): string {
  return responseText
    .replace(/```json:kg-proposals\s*\n[\s\S]*?```/g, '')
    .replace(/```json\s*\n[\s\S]*?```/g, '')
    .trim();
}

// ---------------------------------------------------------------------------
// Analytics pipeline
// ---------------------------------------------------------------------------

/**
 * Runs analytics pipeline: compute daily summaries for the last 7 days,
 * then produce a weekly rollup.
 */
async function runAnalytics(events: Record<string, unknown>[]): Promise<{ rollup: import('../analytics/types.ts').WeeklyRollup; dailySummaries: DailySummary[] }> {
  const today = new Date();
  const dailySummaries: DailySummary[] = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    const dayEvents = filterEventsByDate(events as ScriptGameEvent[], dateStr);
    const summary = computeDailySummary(dayEvents, dateStr);
    dailySummaries.push(summary);
  }

  const weekStart = dailySummaries[0]?.date ?? today.toISOString().slice(0, 10);
  const weekEnd = dailySummaries[dailySummaries.length - 1]?.date ?? weekStart;
  const rollup = computeWeeklyRollup(dailySummaries, weekStart, weekEnd);

  // Write to disk
  const analyticsDir = SYNTHESIS_CONFIG.paths.analyticsDir;
  mkdirSync(analyticsDir, { recursive: true });

  for (const s of dailySummaries) {
    writeFileSync(join(analyticsDir, `${s.date}-daily.json`), JSON.stringify(s, null, 2), 'utf8');
  }
  const weekNum = getISOWeekNumber(new Date(weekStart));
  writeFileSync(join(analyticsDir, `${weekStart.slice(0, 4)}-W${String(weekNum).padStart(2, '0')}-weekly.json`), JSON.stringify(rollup, null, 2), 'utf8');

  return { rollup, dailySummaries };
}

function getISOWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log(`[synthesis] Starting weekly synthesis${isDryRun ? ' (dry run)' : ''}...`);

  // 1. Gather context
  const [gameOverviewParsed, kgRaw] = await Promise.all([
    fetchGameOverview<GameOverviewResponse>(),
    bridgeFetch('/api/kg/state').then(async (r) => r.ok ? await r.json() : null),
  ]);

  const gameOverview = gameOverviewParsed ? JSON.stringify(gameOverviewParsed, null, 2) : '(game state unavailable)';
  const kgState = kgRaw ? JSON.stringify(kgRaw.state, null, 2) : '(KG state unavailable)';

  // Run analytics pipeline
  const events: Record<string, unknown>[] = gameOverviewParsed?.events ?? [];
  let analyticsSection = '';
  try {
    const { rollup } = await runAnalytics(events);
    console.log(`[synthesis] Weekly rollup: velocity=${rollup.trends.completionVelocity.toFixed(1)}, streak=${rollup.trends.streakHealth.toFixed(2)}`);

    analyticsSection = [
      `\n## Weekly Analytics`,
      `- Completion velocity: ${rollup.trends.completionVelocity.toFixed(1)} tasks/day`,
      `- Streak health: ${(rollup.trends.streakHealth * 100).toFixed(0)}%`,
      `- Category balance: ${Object.entries(rollup.trends.categoryBalance).map(([k, v]) => `${k}: ${(v * 100).toFixed(0)}%`).join(', ') || '(no data)'}`,
    ].join('\n');

    // Epoch-transition detection removed 2026-04-25 as part of the
    // reality-model pivot. The game-metaphor fields it consumed
    // (worldState.epoch, loreProfile.worldTheme) are stripped from the
    // store at persist v16, so reading them here would yield a
    // silently-broken epoch trigger. Phase 3 of the pivot may
    // reintroduce a real-world synthesis output here. For now the
    // weekly-synthesis pipeline focuses on KG updates only.
    void gameOverviewParsed;
    void kgRaw;
  } catch (err) {
    console.warn('[synthesis] Analytics pipeline error (non-fatal):', err);
  }

  const prompt = `## Current Game State\n\n${gameOverview}\n\n## Current Knowledge Graph\n\n${kgState}${analyticsSection}\n\nAnalyze the above and produce your weekly synthesis. Propose KG updates and write a synthesis report.`;

  if (isDryRun) {
    console.log('[synthesis] DRY RUN — prompt constructed but not sent to Agent SDK.');
    console.log('[synthesis] Prompt length:', prompt.length, 'chars');
    return;
  }

  // 2. Run Agent SDK
  const { query } = await import('@anthropic-ai/claude-code');
  const abortController = new AbortController();

  console.log('[synthesis] Running Claude Agent SDK...');
  const start = Date.now();

  const messages: unknown[] = [];
  for await (const message of query({
    prompt,
    abortController,
    options: {
      model: SYNTHESIS_CONFIG.model,
      systemPrompt: SYSTEM_PROMPT,
      allowedTools: ['Bash', 'Read'],
    },
  })) {
    messages.push(message);
  }

  const durationMs = Date.now() - start;
  console.log(`[synthesis] Agent SDK completed in ${(durationMs / 1000).toFixed(1)}s`);

  // 3. Extract response text
  const assistantMessages = messages.filter((m: any) => m.type === 'assistant');
  const lastAssistant: any = assistantMessages[assistantMessages.length - 1];
  let responseText = '';
  if (lastAssistant?.message?.content) {
    responseText = lastAssistant.message.content
      .filter((c: any) => c.type === 'text')
      .map((c: any) => c.text)
      .join('');
  }

  // 4. Parse KG proposals from response
  const proposals = parseKGProposals(responseText);
  const reportText = extractReport(responseText);

  // 5. Submit proposals to bridge
  let nodesAdded = 0;
  let edgesAdded = 0;
  let confidenceUpdated = 0;

  if (proposals) {
    // Add proposed nodes
    if (proposals.nodes && proposals.nodes.length > 0) {
      const now = new Date().toISOString();
      const nodes = proposals.nodes.map((n: any) => ({
        ...n,
        status: 'proposed',
        createdAt: n.createdAt || now,
        updatedAt: n.updatedAt || now,
      }));
      const res = await bridgeFetch('/api/kg/nodes', {
        method: 'POST',
        body: JSON.stringify(nodes),
      });
      if (res.ok) {
        const result = await res.json();
        nodesAdded = result.added || 0;
        console.log(`[synthesis] Proposed ${nodesAdded} new KG nodes`);
      } else {
        console.warn(`[synthesis] Failed to submit nodes: ${res.status} ${await res.text()}`);
      }
    }

    // Add proposed edges
    if (proposals.edges && proposals.edges.length > 0) {
      const res = await bridgeFetch('/api/kg/edges', {
        method: 'POST',
        body: JSON.stringify(proposals.edges),
      });
      if (res.ok) {
        const result = await res.json();
        edgesAdded = result.added || 0;
        console.log(`[synthesis] Proposed ${edgesAdded} new KG edges`);
      } else {
        console.warn(`[synthesis] Failed to submit edges: ${res.status} ${await res.text()}`);
      }
    }

    // Apply confidence updates to existing nodes
    if (proposals.confidenceUpdates && proposals.confidenceUpdates.length > 0) {
      for (const update of proposals.confidenceUpdates) {
        const res = await bridgeFetch(`/api/kg/nodes/${encodeURIComponent(update.nodeId)}`, {
          method: 'PATCH',
          body: JSON.stringify({ confidence: update.newConfidence }),
        });
        if (res.ok) {
          confidenceUpdated++;
        } else {
          console.warn(`[synthesis] Failed to update confidence for ${update.nodeId}`);
        }
      }
      if (confidenceUpdated > 0) {
        console.log(`[synthesis] Updated confidence on ${confidenceUpdated} existing nodes`);
      }
    }
  } else {
    console.warn('[synthesis] Could not parse KG proposals from response — saving report only');
  }

  // 6. Save synthesis log
  const stamp = new Date().toISOString().replace(/\.\d{3}Z$/, '').replace(/:/g, '-');
  const runDir = join(SYNTHESIS_CONFIG.paths.runsDir, stamp);
  mkdirSync(runDir, { recursive: true });
  writeFileSync(join(runDir, 'synthesis-log.json'), JSON.stringify({
    timestamp: new Date().toISOString(),
    durationMs,
    model: SYNTHESIS_CONFIG.model,
    promptLength: prompt.length,
    responseLength: responseText.length,
    nodesAdded,
    edgesAdded,
    confidenceUpdated,
    proposalsParsed: proposals !== null,
  }, null, 2));
  writeFileSync(join(runDir, 'response.md'), responseText);
  if (reportText) {
    writeFileSync(join(runDir, 'report.md'), reportText);
  }

  console.log(`[synthesis] Log saved to ${runDir}`);

  // 7. Write synthesis report to Obsidian (if CLI available)
  const obsidianContent = reportText || responseText;
  if (SYNTHESIS_CONFIG.vaultPath && obsidianContent) {
    try {
      const { execFileSync } = await import('child_process');
      const dateStr = new Date().toISOString().slice(0, 10);
      execFileSync('obsidian', [
        'create',
        `name=Priaxis/Syntheses/${dateStr}`,
        `content=${obsidianContent}`,
        'silent',
      ], { stdio: 'inherit' });
      console.log(`[synthesis] Report written to Obsidian: Priaxis/Syntheses/${dateStr}`);
    } catch {
      console.warn('[synthesis] Obsidian CLI not available — skipping vault write.');
    }
  }

  // 8. Update lastSynthesis on bridge
  try {
    const kgRes = await bridgeFetch('/api/kg/state');
    if (kgRes.ok) {
      const { state: currentKG } = await kgRes.json();
      currentKG.lastSynthesis = new Date().toISOString();
      await bridgeFetch('/api/kg/state', {
        method: 'POST',
        body: JSON.stringify(currentKG),
      });
    }
  } catch {
    // ignore — bridge may be unavailable
  }

  console.log('[synthesis] Done.');
}

main().catch((err) => {
  console.error('[synthesis] Fatal error:', err);
  process.exit(1);
});
