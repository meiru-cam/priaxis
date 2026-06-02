#!/usr/bin/env npx tsx
/**
 * forecast-board-agent.ts — Generates a Metaculus-style forecast board.
 *
 * Uses the Claude Agent SDK directly (not via the bridge proxy) so we can
 * register the priaxis MCP server in `mcpServers` config. Claude calls
 * priaxis_overview / habit_list / quest_list / task_list / kg / journal
 * tools as it needs evidence, and emits a JSON ForecastBoard.
 *
 * Output: <repo>/runs/forecasts/board.json
 *
 * Usage:
 *   npx tsx scripts/agents/forecast-board-agent.ts
 *   npx tsx scripts/agents/forecast-board-agent.ts --max=10        (cap question count)
 */

import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { query, type Options, type SDKAssistantMessage } from '@anthropic-ai/claude-agent-sdk';
import type { ForecastBoard, Forecast } from '../../src/types/forecast';
import { captureClaudeRun } from '../ai/claude-capture.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
// scripts/agents/ → repo root is two levels up (was '..' before the scripts/
// subdir reorg, which silently pointed PROJECT_ROOT at scripts/).
const PROJECT_ROOT = resolve(__dirname, '..', '..');

// --- Setup ---

function loadEnv(): void {
  if (process.env.BRIDGE_TOKEN) return;
  try {
    const envPath = resolve(__dirname, '..', '..', '.env');
    const envContent = readFileSync(envPath, 'utf-8');
    for (const line of envContent.split('\n')) {
      const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].trim();
      }
    }
  } catch {
    // .env may not exist
  }
}

loadEnv();

// --- Args ---

const args = process.argv.slice(2);
const maxArg = args.find((a) => a.startsWith('--max='));
// Hard cap at 10 — board fits 10 cards without over-rendering, and forcing
// the agent to pick its 10 best questions improves selection density.
const MAX_FORECASTS = maxArg ? Math.max(1, Math.min(10, parseInt(maxArg.split('=')[1], 10) || 10)) : 10;

// --- Prompt ---

const PROMPT = `You are a forecaster reasoning over the user's life-management data. Use the priaxis MCP tools to read habits (with completionHistory), quests, tasks (with deadlines), seasons, weekly goals, recent journal entries, KG values, and recent events. Then generate ${MAX_FORECASTS} probabilistic forecast questions covering DIFFERENT KINDS of forecasts — not just "will X be completed by Y".

## Output language

Start by calling priaxis_overview and read \`ui.language\`.

- If \`ui.language\` is \`zh\`, write every user-visible generated field in Simplified Chinese: \`question\`, \`rationale\`, \`evidence[]\`, and \`swingAction.description\`.
- If \`ui.language\` is \`en\`, write those fields in English.
- JSON keys and enum values stay in English.
- Preserve actual habit/task/quest/season names exactly as they appear in the tools, even when the surrounding sentence is in the other language.

## Forecast kinds you must spread across

Pick from this palette to compose the most informative ${MAX_FORECASTS} questions for the user's *current* situation. Don't try to use every kind every run — pick the ones with strongest signal in their data.

**Completion / outcome kinds:**

1. **Habit equipment** — "Will [habit] reach 'equipped' status by [date]?" Equipped = ≥21 of 30 consecutive days, or 6 of last 7 days for ≥4 weeks running. Tie probability to current rate + trend.

2. **Compound benefit threshold (binary)** — "Will user accumulate ≥[N] hours/sessions/instances of [downstream effect] by [date]?" Examples:
   - "Will user accumulate ≥45 hours of pre-work morning capacity by 2026-09-30?" (sleep × 1.5h)
   - "Will user complete ≥10 deep-work sessions tied to Sleep before 23:00 by [date]?"
   Pick threshold from current rate × horizon. **Magnitude framings ("how many hours") must be REWORDED into ≥N thresholds** — the board only displays binary forecasts.

3. **Task deadline** — "Will [task name] be done by [task's actual deadline]?" Use real deadlines, not invented ones.

4. **Quest completion velocity** — "Will [quest name] be completed by [calibrated date], given current task throughput?"

5. **Season / life-level composite** — "Will [season name] hit its end-state by [end date]?" / "Will user secure [life outcome] by [date]?" Composite of upstream tasks/quests.

**State-transition kinds (NEW — not just terminal completion):**

6. **Activation** — "Will [task name] move to in_progress by [date]?" Captures activation friction; many tasks die at \`todo\` forever. Especially valuable for upstream blockers in active quests.

7. **Abandonment risk** — "Will [habit name] go ≥14 days with no check-in by [date]?" Early warning for habits going dormant. Inverse of equipment.

8. **Rate change (direction)** — "Will [habit name] rate climb from current X% to ≥Y% over next 30 days?" Captures direction of travel; differs from absolute equipment forecast.

**Throughput / engagement kinds (NEW):**

9. **Velocity / weekly throughput** — "Will user complete ≥N tasks across all categories this week?" / "Will user complete ≥M tasks tied to [season name] this week?" Short horizon, fast feedback.

10. **Category balance** — uses the season categories (career, health, connect, explore). Three sub-flavors:
   - Coverage: "Will user log activity in ≥3 of 4 categories this week?"
   - Per-area baseline: "Will [category]-area task completions reach ≥3 this week?"
   - Allocation guard: "Will career-area completions stay below 70% of total this week?" — guards against imbalance.

11. **Engagement signal** — "Will user log a weekly review next Sunday?" / "Will user create or update ≥2 quests this week?" / "Will user check in to ≥1 habit on N of next 7 days?" — system-use signals.

**Conditional / swing-driven (always strongly preferred):**

12. **Negative-space conditional** — "If user does NOT [specific action] by [date], P([downstream consequence])?" Force the negative framing. Examples:
   - "If user does not move 'Rewrite M2' to in_progress by 2026-04-30, P(quest deadline missed)?"
   - "If sleep rate stays at 0% for the next 14 days, P(any health-area target met by season end)?"

13. **Conditional / swing-driven** — Hinges on a single concrete user action. P-difference between done/not-done should be ≥0.25. Examples:
   - "If user submits BridgeHouse this week, P(at least one interview booked by 2026-05-31)?"
   - "If user backfills the sleep habit by Sunday, P(reaches 'equipped' by 2026-06-30)?"

**Required coverage for any run:** at least 1 swing-driven conditional (kind 13), at least 1 task deadline OR activation (kind 3 or 6), at least 1 habit-related forecast (kind 1, 2, 7, 8). The remaining slots should pick whichever kinds carry the most signal in the user's data this week.

## Output shape — ONE JSON array, no prose around it

For each forecast emit exactly this:
{
  "id": "stable-slug-derived-from-question",
  "question": "Yes/no question resolving at horizon. Phrase actively.",
  "type": "habit" | "task" | "quest" | "season" | "conditional" | "life",
  "linkedEntities": [{"kind": "habit|task|quest|season|value|pattern", "id": "<actual id from tools>", "name": "<actual name>"}],
  "horizon": {"until": "YYYY-MM-DD", "days": <integer>},
  "probability": 0.0-1.0,
  "rationale": "2-4 sentences citing observable facts. No motivational language.",
  "evidence": ["concrete fact you READ from a tool", "another fact", ...],
  "swing": 0.0-1.0,
  "swingAction": {"description": "ONE concrete time-bound action the user can take this week", "pIfDone": 0.0-1.0, "pIfNotDone": 0.0-1.0}
}

The first character of your response must be '[' and the last character must be ']'. No markdown fences, no commentary.

## Hard rules

- **Probabilities must be calibrated, not flattering.** If evidence shows 0/14 days completed, "≥70% rate" deserves P ≤ 0.10.
- **Every "evidence" entry must be a fact you read from a tool**, never a guess.
- **Evidence cites entities by NAME, never by raw ID.** Wrong: "mq_1775924666073_04qnwj7v8: 0%, deadline 2026-04-30". Right: "Quest 'Book physio appointment': 0% progress, deadline 2026-04-30". Same for habits and tasks. IDs only belong inside \`linkedEntities[].id\`, never in evidence strings or rationale prose.
- **Magnitude framings (how-many) → rephrase as binary thresholds (≥N).** The board only displays binary forecasts.
- **swingAction must be ONE specific action this week**, not "keep going". The action description should be unambiguous and time-bound (e.g. "Submit BridgeHouse application by Sunday", "Book physio appointment by Wed").
- **swing should be calibrated**: \`swing = pIfDone - pIfNotDone\` should be ≥ 0.2 for the question to count as a swing-driven conditional.
- **Sort the array by "swing" descending** (most actionable first).
- **Use tool calls aggressively** — at least habit_list, quest_list, task_list, season_list, kg_values, journal_weekly_list, journal_daily_list, event_list. Read habit completion history with habit_show. For task/quest categories, you may need season_show to resolve a quest's seasonId → season.category.
- **No vibes.** If you don't have enough data, lower the probability and explain the uncertainty in rationale/evidence.
- **Respect the selected app language from \`priaxis_overview.ui.language\` for all generated human-readable forecast content.**

Begin.`;

// --- Run ---

async function main() {
  console.log(`[forecast-board-agent] starting (max=${MAX_FORECASTS}, model=claude-sonnet-4-6)`);

  const options: Options = {
    mcpServers: {
      priaxis: {
        type: 'stdio',
        command: 'node',
        // priaxis-mcp.js lives in scripts/bridge/ (was joined from __dirname
        // directly before the scripts/ subdir reorg).
        args: [join(__dirname, '..', 'bridge', 'priaxis-mcp.js')],
        env: { ...process.env } as Record<string, string>,
      },
    },
    allowedTools: [
      'mcp__priaxis__priaxis_overview',
      'mcp__priaxis__priaxis_habit_list',
      'mcp__priaxis__priaxis_habit_show',
      'mcp__priaxis__priaxis_quest_list',
      'mcp__priaxis__priaxis_quest_show',
      'mcp__priaxis__priaxis_task_list',
      'mcp__priaxis__priaxis_task_show',
      'mcp__priaxis__priaxis_season_list',
      'mcp__priaxis__priaxis_season_show',
      'mcp__priaxis__priaxis_kg_values',
      'mcp__priaxis__priaxis_kg_goals',
      'mcp__priaxis__priaxis_kg_patterns',
      'mcp__priaxis__priaxis_kg_search',
      'mcp__priaxis__priaxis_journal_weekly_list',
      'mcp__priaxis__priaxis_journal_daily_list',
      'mcp__priaxis__priaxis_event_list',
    ],
    model: 'claude-sonnet-4-6',
    maxTurns: 50,
    cwd: PROJECT_ROOT,
  };

  const responseChunks: string[] = [];
  const toolCallCounts = new Map<string, number>();
  const sdkMessages: unknown[] = [];
  const runStart = Date.now();

  const stream = query({ prompt: PROMPT, options });

  for await (const msg of stream) {
    sdkMessages.push(msg);
    if (msg.type === 'assistant') {
      const content = (msg as SDKAssistantMessage).message?.content;
      if (!Array.isArray(content)) continue;
      for (const block of content as Array<{ type: string; text?: string; name?: string }>) {
        if (block.type === 'text' && typeof block.text === 'string') {
          responseChunks.push(block.text);
        } else if (block.type === 'tool_use') {
          const name = block.name ?? 'unknown';
          toolCallCounts.set(name, (toolCallCounts.get(name) ?? 0) + 1);
        }
      }
    } else if (msg.type === 'result') {
      // Fallback: if assistant text didn't stream as a `text` block, take the
      // final result string instead. Keeps us from emitting an empty response.
      const r = msg as { subtype?: string; result?: string };
      if (r.subtype === 'success' && responseChunks.length === 0 && r.result) {
        responseChunks.push(r.result);
      }
    }
  }

  // Capture the full run to runs/llm-calls/ (parity with the DeepSeek lane).
  // The returned traceId is stamped onto the board so each forecast batch is
  // joinable to its generating LLM run when verdicts are scored later.
  const { traceId } = captureClaudeRun({
    agent: 'forecast-board-agent',
    model: 'claude-sonnet-4-6',
    input: { prompt: PROMPT },
    sdkMessages,
    durationMs: Date.now() - runStart,
    callsDir: join(PROJECT_ROOT, 'runs', 'llm-calls'),
  });

  const text = responseChunks.join('').trim();
  console.log(`[forecast-board-agent] received ${text.length} chars from Claude (trace ${traceId})`);
  console.log(
    `[forecast-board-agent] tool calls:`,
    Array.from(toolCallCounts.entries()).map(([n, c]) => `${n}=${c}`).join(' ') || '(none)',
  );

  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    console.error('[forecast-board-agent] no JSON array found in response. First 500 chars:');
    console.error(text.slice(0, 500));
    process.exit(2);
  }

  let forecasts: Forecast[];
  try {
    forecasts = JSON.parse(jsonMatch[0]) as Forecast[];
  } catch (parseErr) {
    console.error(`[forecast-board-agent] JSON parse failed: ${parseErr instanceof Error ? parseErr.message : parseErr}`);
    console.error('first 500 chars of attempted parse:', jsonMatch[0].slice(0, 500));
    process.exit(2);
  }

  const generatedAt = new Date().toISOString();
  for (const f of forecasts) {
    if (!f.generatedAt) f.generatedAt = generatedAt;
  }
  forecasts.sort((a, b) => (b.swing ?? 0) - (a.swing ?? 0));

  const board: ForecastBoard = {
    generatedAt,
    modelId: 'claude-sonnet-4-6',
    traceId,
    forecasts,
  };

  const dir = join(PROJECT_ROOT, 'runs', 'forecasts');
  mkdirSync(dir, { recursive: true });
  const filePath = join(dir, 'board.json');
  writeFileSync(filePath, JSON.stringify(board, null, 2), 'utf8');

  console.log(`[forecast-board-agent] wrote ${forecasts.length} forecasts to ${filePath}`);
  for (const f of forecasts) {
    console.log(`  [${f.type}] swing=${(f.swing ?? 0).toFixed(2)} P=${f.probability.toFixed(2)} ${f.question}`);
  }
}

main().catch((err: Error) => {
  console.error('[forecast-board-agent] error:', err.message);
  if (err.stack) console.error(err.stack);
  process.exit(1);
});
