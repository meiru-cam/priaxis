// scripts/training/export-review-pairs.ts
//
// Joins the LLM-call trace corpus (runs/llm-calls) with the verdict corpus
// (runs/verdicts) by traceId and emits DPO + SFT training examples. Pure core
// (buildTrainingPairs) + a thin CLI. Replaces the dead Council/trajectory
// exporter (scripts/training/export.ts).
import { readdirSync, statSync, readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { DPOPair, SFTExample } from './types.ts';

interface Trace { traceId: string; input?: { systemPrompt?: string; messages?: Array<{ role: string; content: string }> }; }
interface Verdict {
  traceId: string | null; type: string; outcome: 'accept' | 'edit' | 'reject';
  aiDraft: unknown; userFinal: unknown; fieldsChanged: string[]; rating: number | null; ts: string;
}
export interface ExportResult {
  dpo: DPOPair[]; sft: SFTExample[];
  stats: { dpoPairs: number; sftExamples: number; orphanVerdicts: number; rejectedNoReplacement: number; unlabeledTraces: number };
}

const SYSTEM_DAILY = 'You generate a concise daily review (successes + mood) from the user\'s day.';
const SYSTEM_WEEKLY = 'You generate a concise weekly review (challenges, next-week adjustments, mood, satisfaction) from the user\'s week.';
const systemFor = (type: string): string => (type === 'weekly' ? SYSTEM_WEEKLY : SYSTEM_DAILY);

function renderPrompt(input: Trace['input']): string {
  if (!input) return '';
  const sys = input.systemPrompt ? `${input.systemPrompt}\n\n` : '';
  const msgs = (input.messages ?? []).map((m) => m.content).join('\n');
  return `${sys}${msgs}`.trim();
}

function renderOutput(x: unknown): string {
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    if ('successes' in o) {
      const d = o as { successes?: Array<{ content: string }>; mood?: string };
      const lines = (d.successes ?? []).map((s) => `- ${s.content}`).join('\n');
      return `${lines}\nMood: ${d.mood ?? ''}`.trim();
    }
    if ('challenges' in o || 'nextWeekAdjustments' in o) {
      const w = o as { challenges?: string; nextWeekAdjustments?: string; mood?: string; satisfaction?: number };
      return [
        `Challenges: ${w.challenges ?? ''}`,
        `Next week adjustments: ${w.nextWeekAdjustments ?? ''}`,
        `Mood: ${w.mood ?? ''}`,
        `Satisfaction: ${w.satisfaction ?? ''}`,
      ].join('\n').trim();
    }
  }
  return JSON.stringify(x);
}

/** Pure join + Approach A mapping. Deterministic ordering by traceId. */
export function buildTrainingPairs(traces: Trace[], verdicts: Verdict[]): ExportResult {
  const traceById = new Map<string, Trace>();
  for (const t of traces) if (t.traceId) traceById.set(t.traceId, t);

  const latest = new Map<string, Verdict>();
  for (const v of verdicts) {
    if (!v.traceId) continue;
    const prev = latest.get(v.traceId);
    if (!prev || v.ts > prev.ts) latest.set(v.traceId, v);
  }

  const dpo: DPOPair[] = [];
  const sft: SFTExample[] = [];
  const stats = { dpoPairs: 0, sftExamples: 0, orphanVerdicts: 0, rejectedNoReplacement: 0, unlabeledTraces: 0 };

  for (const traceId of [...latest.keys()].sort()) {
    const v = latest.get(traceId)!;
    const trace = traceById.get(traceId);
    if (!trace) { stats.orphanVerdicts += 1; continue; }
    const prompt = renderPrompt(trace.input);

    if (v.outcome === 'edit') {
      dpo.push({ prompt, chosen: renderOutput(v.userFinal), rejected: renderOutput(v.aiDraft) });
      sft.push({ system: systemFor(v.type), instruction: prompt, response: renderOutput(v.userFinal) });
    } else if (v.outcome === 'accept') {
      sft.push({ system: systemFor(v.type), instruction: prompt, response: renderOutput(v.aiDraft) });
    } else {
      if (v.userFinal) {
        dpo.push({ prompt, chosen: renderOutput(v.userFinal), rejected: renderOutput(v.aiDraft) });
      } else {
        stats.rejectedNoReplacement += 1;
      }
    }
  }

  for (const t of traces) if (t.traceId && !latest.has(t.traceId)) stats.unlabeledTraces += 1;

  stats.dpoPairs = dpo.length;
  stats.sftExamples = sft.length;
  return { dpo, sft, stats };
}

// --- IO + CLI ---

function readJsonlRecursive<T>(root: string): T[] {
  if (!existsSync(root)) return [];
  const out: T[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.jsonl')) {
        for (const line of readFileSync(p, 'utf8').split('\n')) {
          const s = line.trim();
          if (s) { try { out.push(JSON.parse(s) as T); } catch { /* skip malformed */ } }
        }
      }
    }
  };
  walk(root);
  return out;
}

function writeJsonl(path: string, rows: unknown[]): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.cwd();
  const traces = readJsonlRecursive<Trace>(join(root, 'runs', 'llm-calls'));
  const verdicts = readJsonlRecursive<Verdict>(join(root, 'runs', 'verdicts'));
  const { dpo, sft, stats } = buildTrainingPairs(traces, verdicts);
  writeJsonl(join(root, 'training-data', 'dpo.jsonl'), dpo);
  writeJsonl(join(root, 'training-data', 'sft.jsonl'), sft);
  console.log('[export-review-pairs]', JSON.stringify(stats));
}
