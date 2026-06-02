#!/usr/bin/env npx tsx
/**
 * review-agent.ts — Scheduled Review Agent
 *
 * Runs at 8pm daily (daily review) or Sunday 21:00 (weekly review).
 * Collects data from the MCP bridge, generates a review draft via Claude,
 * pushes it back to the bridge, and sends a macOS notification.
 *
 * Usage:
 *   npx tsx scripts/agents/review-agent.ts          # daily (default)
 *   npx tsx scripts/agents/review-agent.ts daily
 *   npx tsx scripts/agents/review-agent.ts weekly
 */

import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { buildDailyReviewPrompt } from '../../src/lib/ai/prompts/daily-review';
import { buildWeeklyReviewPrompt } from '../../src/lib/ai/prompts/weekly-review';
import { buildWeeklySituationQuery, formatPrecedentBlock } from '../../src/lib/ai/memory-precedent';
import { formatKnownPatternsBlock } from '../../src/lib/ai/kg-patterns';
import { parseAIJson } from '../../src/lib/ai/parse-json';
import type { DailyReviewOutput, WeeklyReviewOutput } from '../../src/lib/ai/prompts/common';
import type { ReviewDraftInput } from '../../src/types/review-draft';

const __dirname = dirname(fileURLToPath(import.meta.url));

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

const BRIDGE_PORT = process.env.BRIDGE_PORT || process.env.VITE_BRIDGE_PORT || '3002';
const BRIDGE_URL = `http://127.0.0.1:${BRIDGE_PORT}`;
const type = (process.argv[2] || 'daily') as 'daily' | 'weekly';

function headers(): Record<string, string> {
  const token = process.env.BRIDGE_TOKEN || process.env.VITE_BRIDGE_TOKEN || '';
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) h['x-bridge-token'] = token;
  return h;
}

// --- Bridge API ---

async function fetchBridgeData<T = unknown>(endpoint: string): Promise<T> {
  const res = await fetch(`${BRIDGE_URL}${endpoint}`, { headers: headers() });
  if (!res.ok) {
    throw new Error(`Bridge ${endpoint} returned ${res.status}: ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

// --- Helpers ---

interface GameState {
  customTasks?: Array<{ id: string; name: string; status: string; importance?: string; deadline?: string; linkedMainQuestId?: string; questId?: string }>;
  archivedTasks?: Array<{ name: string; completedAt?: string; linkedMainQuestId?: string; questId?: string }>;
  mainQuests?: Array<{ id: string; title?: string; name?: string; status?: string; progress?: number; importance?: string }>;
  habits?: Array<{ name: string; active?: boolean; completedDates?: string[] }>;
}

function resolveQuestName(
  task: { linkedMainQuestId?: string; questId?: string },
  quests: Array<{ id: string; title?: string; name?: string }>
): string | undefined {
  const questId = task.linkedMainQuestId ?? task.questId;
  if (!questId) return undefined;
  const q = quests.find(q => q.id === questId);
  return q ? (q.title ?? q.name ?? '') : undefined;
}

// --- Data Collection ---

async function collectDailyData(date: string) {
  const stateResp = await fetchBridgeData<{ state?: GameState } & GameState>('/api/game/state');
  const state = stateResp.state ?? stateResp;

  const archivedTasks = state.archive?.tasks ?? [];
  const mainQuests = state.entities?.quests ?? [];
  const habits = state.recurring?.habits ?? [];

  const completedTasks = archivedTasks
    .filter(t => (t.completedAt ?? '').startsWith(date))
    .map(t => ({
      name: t.name,
      completedAt: t.completedAt ?? '',
      questName: resolveQuestName(t, mainQuests),
    }));

  const habitStatus = (habits)
    .filter(h => h.active !== false)
    .map(h => ({
      name: h.name,
      checkedIn: Array.isArray(h.completedDates)
        ? h.completedDates.some(d => d.startsWith(date))
        : false,
    }));

  return { date, completedTasks, habits: habitStatus };
}

async function collectWeeklyData(weekStartDate: string) {
  const stateResp = await fetchBridgeData<{ state?: GameState } & GameState>('/api/game/state');
  const state = stateResp.state ?? stateResp;

  const customTasks = state.entities?.tasks ?? [];
  const archivedTasks = state.archive?.tasks ?? [];
  const mainQuests = state.entities?.quests ?? [];
  const habits = state.recurring?.habits ?? [];

  // Week range
  const weekStart = new Date(weekStartDate);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const completedTasks = archivedTasks
    .filter(t => {
      const c = t.completedAt ?? '';
      const d = new Date(c);
      return d >= weekStart && d < weekEnd;
    })
    .map(t => ({
      name: t.name,
      completedAt: t.completedAt ?? '',
      questName: resolveQuestName(t, mainQuests),
    }));

  const now = new Date();
  const missedTasks = customTasks
    .filter(t => {
      if (t.status === 'completed') return false;
      if (!t.deadline) return false;
      return new Date(t.deadline) < now;
    })
    .map(t => ({
      name: t.name,
      importance: t.importance,
    }));

  const habitStatus = habits
    .filter(h => h.active !== false)
    .map(h => ({
      name: h.name,
      checkedIn: Array.isArray(h.completedDates)
        ? h.completedDates.some(d => {
            const hd = new Date(d);
            return hd >= weekStart && hd < weekEnd;
          })
        : false,
    }));

  const activeQuests = (mainQuests)
    .filter(q => q.status === 'active')
    .map(q => ({
      name: q.title ?? q.name ?? '',
      progress: q.progress ?? 0,
    }));

  // Fetch daily successes from existing daily drafts
  const dailySuccesses: Array<{ date: string; successes: string[] }> = [];
  // Try to get daily review drafts for the week
  try {
    const drafts = await fetchBridgeData<Array<{ date: string; aiOutput?: DailyReviewOutput }>>('/api/game/review-drafts?type=daily');
    for (const draft of drafts) {
      const d = new Date(draft.date);
      if (d >= weekStart && d < weekEnd && draft.aiOutput?.successes) {
        dailySuccesses.push({
          date: draft.date,
          successes: draft.aiOutput.successes.map(s => s.content),
        });
      }
    }
  } catch {
    // daily drafts may not be available
  }

  return {
    weekStartDate,
    completedTasks,
    missedTasks,
    habits: habitStatus,
    activeQuests,
    dailySuccesses,
  };
}

// --- DeepSeek API (via bridge /ai/deepseek/query — captures every run) ---

async function callDeepSeek<T>(prompt: string, agentLabel: string): Promise<{ parsed: T; traceId: string }> {
  const res = await fetch(`${BRIDGE_URL}/ai/deepseek/query`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      messages: [{ role: 'user', content: prompt }],
      agent: agentLabel,
    }),
  });

  if (!res.ok) {
    throw new Error(`DeepSeek API call failed: ${res.status} ${await res.text()}`);
  }

  const data = await res.json() as { text?: string; traceId?: string };
  const parsed = parseAIJson<T>(data.text ?? '');
  if (!parsed) {
    throw new Error(`Failed to parse DeepSeek response. Raw:\n${(data.text ?? '').slice(0, 500)}`);
  }
  return { parsed, traceId: data.traceId ?? '' };
}

// --- Main ---

async function fetchUILanguage(): Promise<'en' | 'zh'> {
  try {
    const snap = await fetchBridgeData<{ state?: { ui?: { language?: string } } }>('/api/state/snapshot');
    const lang = snap.state?.ui?.language;
    return lang === 'en' ? 'en' : 'zh';
  } catch {
    return 'en';
  }
}

// Best-effort: returns a "Past precedent" suffix, or '' on empty/degraded/error.
async function fetchMemoryPrecedent(input: Awaited<ReturnType<typeof collectWeeklyData>>): Promise<string> {
  try {
    const res = await fetch(`${BRIDGE_URL}/api/game/memory/search`, {
      method: 'POST', headers: headers(),
      body: JSON.stringify({ query: buildWeeklySituationQuery(input), filters: { period: 'weekly' }, k: 3 }),
    });
    if (!res.ok) return '';
    const data = await res.json() as { results?: unknown[]; degraded?: boolean };
    if (data.degraded || !data.results?.length) return '';
    return formatPrecedentBlock(data.results as never);
  } catch {
    return '';
  }
}

// Best-effort: returns a "Confirmed patterns" block, or '' on empty/degraded/error.
// kgState is browser-persisted — only as fresh as the last frontend push.
// If the app hasn't synced recently this block is silently empty (degraded-safe).
async function fetchKnownPatterns(_input: Awaited<ReturnType<typeof collectWeeklyData>>): Promise<string> {
  try {
    const res = await fetch(`${BRIDGE_URL}/api/kg/state`, {
      headers: headers(),
    });
    if (!res.ok) return '';
    const data = await res.json() as { state?: { nodes?: unknown[] } };
    const nodes = data?.state?.nodes || [];
    return formatKnownPatternsBlock(nodes as never);
  } catch {
    return '';
  }
}

async function main(): Promise<void> {
  const today = new Date().toISOString().split('T')[0];
  console.log(`[review-agent] Generating ${type} review for ${today}...`);

  const lang = await fetchUILanguage();
  console.log(`[review-agent] UI language: ${lang}`);

  let prompt: string;
  let aiOutput: DailyReviewOutput | WeeklyReviewOutput;
  let date: string;
  let rawInput: ReviewDraftInput;
  let traceId = '';

  if (type === 'weekly') {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    monday.setHours(0, 0, 0, 0);
    const weekStart = monday.toISOString().split('T')[0];

    const input = await collectWeeklyData(weekStart);
    prompt = buildWeeklyReviewPrompt({ ...input, lang });
    const precedentBlock = await fetchMemoryPrecedent(input);
    const patternsBlock = await fetchKnownPatterns(input);
    prompt += precedentBlock + patternsBlock;
    const weeklyResult = await callDeepSeek<WeeklyReviewOutput>(prompt, 'review-agent:weekly');
    aiOutput = weeklyResult.parsed;
    traceId = weeklyResult.traceId;
    date = weekStart;
    rawInput = {
      date: weekStart,
      type: 'weekly',
      tasks: { completed: input.completedTasks, missed: input.missedTasks },
      habits: input.habits,
      activeQuests: input.activeQuests,
      dailySuccesses: input.dailySuccesses,
    };
  } else {
    const input = await collectDailyData(today);

    // Skip the Claude call entirely when there's nothing to summarize. The
    // prompt is instructed to return an empty successes array in this case
    // anyway, so paying the API cost would only produce a draft the user
    // sees as a blank modal with a misleading "AI suggested..." banner.
    const noActivity = input.completedTasks.length === 0
      && input.habits.every(h => !h.checkedIn);
    if (noActivity) {
      console.log(`[review-agent] No completed tasks or habit check-ins for ${today} — skipping draft generation.`);
      return;
    }

    prompt = buildDailyReviewPrompt({ ...input, lang });
    const dailyResult = await callDeepSeek<DailyReviewOutput>(prompt, 'review-agent:daily');
    aiOutput = dailyResult.parsed;
    traceId = dailyResult.traceId;
    date = today;

    // Defensive backstop: even with activity, if Claude returns zero
    // successes (judged nothing meaningful), don't push an empty draft.
    const daily = aiOutput as DailyReviewOutput;
    if (!daily.successes || daily.successes.length === 0) {
      console.log(`[review-agent] Claude returned empty successes for ${today} — skipping draft push.`);
      return;
    }

    rawInput = {
      date: today,
      type: 'daily',
      tasks: { completed: input.completedTasks },
      habits: input.habits,
    };
  }

  console.log(`[review-agent] Data collected. Pushing draft...`);

  const draftPayload = {
    type,
    date,
    traceId,
    aiOutput,
    content: aiOutput,
    rawInput,
  };

  const pushRes = await fetch(`${BRIDGE_URL}/api/game/review-drafts`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(draftPayload),
  });

  if (!pushRes.ok) {
    throw new Error(`Failed to push draft: ${pushRes.status} ${await pushRes.text()}`);
  }

  const result = await pushRes.json() as { id?: string };
  console.log(`[review-agent] Draft saved: ${result.id}`);

  // macOS notification
  try {
    const title = type === 'daily' ? 'Daily' : 'Weekly';
    execSync(
      `osascript -e 'display notification "Your AI ${type} review is ready" with title "${title} Review Ready"'`
    );
  } catch {
    console.warn('[review-agent] macOS notification failed');
  }
}

main().catch((err: Error) => {
  console.error('[review-agent] Error:', err.message);
  process.exit(1);
});
