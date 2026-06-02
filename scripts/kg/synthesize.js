// scripts/kg/synthesize.js
import { randomUUID } from 'node:crypto';
import { runAgent } from '../ai/agent-loop.js';
import { TOOL_SCHEMAS, makeToolHandlers } from './synthesis-tools.js';

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

// Models often wrap the JSON array in prose and/or a markdown fence despite the
// prompt. Extract the array robustly: prefer a fenced block, else slice from the
// first '[' to the last ']'.
export function extractJsonArray(text) {
  const s = String(text);
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1] : s;
  const start = candidate.indexOf('[');
  const end = candidate.lastIndexOf(']');
  if (start === -1 || end === -1 || end < start) return candidate.trim();
  return candidate.slice(start, end + 1);
}

export function mapProposalsToNodes(raw, existingPatterns = []) {
  if (!Array.isArray(raw)) return [];
  const taken = new Set(
    existingPatterns
      .filter((n) => n.type === 'pattern' && (n.status === 'confirmed' || n.status === 'rejected'))
      .map((n) => norm(n.label))
  );
  const now = new Date().toISOString();
  const out = [];
  for (const p of raw) {
    if (!p || typeof p.title !== 'string' || !p.title.trim()) continue;
    const key = norm(p.title);
    if (taken.has(key)) continue;
    taken.add(key);
    const confidence = typeof p.confidence === 'number' ? Math.max(0, Math.min(1, p.confidence)) : 0.5;
    const evidence = typeof p.evidence === 'string' ? p.evidence : '';
    out.push({
      id: `kg_${randomUUID()}`,
      type: 'pattern',
      label: p.title.trim(),
      description: evidence ? `${p.description || ''}\n\nEvidence: ${evidence}`.trim() : (p.description || ''),
      confidence,
      status: 'proposed',
      source: 'inferred',
      linkedEntities: [],
      tags: [],
      createdAt: now,
      updatedAt: now,
    });
  }
  return out;
}

const SYSTEM_PROMPT = `You are a reflection agent for a personal life-management system. Investigate the user's recent cases and behavioural events using the tools, then identify recurring BEHAVIOURAL PATTERNS about them.

Rules:
- Use tools to ground every claim in real counts/weeks. Call list_existing_patterns first.
- HABIT DATA: habit completions are NOT in the event stream. search_events has NO 'habit.completed' (or similar) type — a 0 result there means the event does not exist, NOT that habits were missed. Judge habit adherence ONLY from get_quests_seasons_habits.habits[].completionDaysInWindow / byWeek / lastCompleted. Never claim habits were missed or "collapsed" unless those fields show zero completions.
- QUEST PROGRESS is a current SNAPSHOT (single number 0–100), not a time series. get_quests_seasons_habits.quests[].progress is "as of now" only — there is NO historical week-by-week quest progress available. Never make week-by-week or "through week of X" claims about quest progress; never assert a quest was at N% in a specific past week. You may cite the current progress (e.g. "LeetCode currently 33%") but not its trajectory.
- Do NOT repeat any existing confirmed pattern, and do NOT re-propose any rejected one.
- Output ONLY a JSON array (no prose, no markdown fences) of at most {K} items:
  [{"title": string, "description": string, "confidence": 0-1, "evidence": "cite concrete counts/weeks"}]
- Prefer fewer, well-evidenced patterns. Write in English.`;

export async function synthesizePatterns({ root, gameState, existingPatterns = [], k = 5, weeks = 8, runAgentFn = runAgent } = {}) {
  try {
    const handlers = makeToolHandlers({ root, gameState, existingPatterns, weeks });
    const { text, traceId } = await runAgentFn({
      agent: 'kg-synthesis',
      systemPrompt: SYSTEM_PROMPT.replace('{K}', String(k)),
      messages: [{ role: 'user', content: `Synthesize behavioural patterns from roughly the last ${weeks} weeks.` }],
      tools: TOOL_SCHEMAS,
      toolHandlers: handlers,
      maxTurns: 8,
      model: process.env.DEEPSEEK_MODEL || process.env.VITE_DEEPSEEK_MODEL,
    });
    let parsed;
    try { parsed = JSON.parse(extractJsonArray(text)); }
    catch { return { proposed: [], degraded: true }; }
    const proposed = mapProposalsToNodes(parsed, existingPatterns).slice(0, k);
    return { proposed, degraded: false, ...(traceId ? { traceId } : {}) };
  } catch {
    return { proposed: [], degraded: true };
  }
}
