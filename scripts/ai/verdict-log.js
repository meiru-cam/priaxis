/**
 * Append-only writer for the verdict corpus, parallel to the LLM-call corpus
 * (scripts/ai/llm-capture.js). One JSONL line per user verdict on an AI draft,
 * partitioned by month: runs/verdicts/YYYY-MM/DD.jsonl. Joined to LLMCallTrace
 * by traceId at export time.
 *
 * @typedef {Object} VerdictEntry
 * @property {1} schemaVersion
 * @property {string|null} traceId
 * @property {string} ts
 * @property {'daily'|'weekly'} type
 * @property {'accept'|'edit'|'reject'} outcome
 * @property {Object} aiDraft
 * @property {Object|null} userFinal
 * @property {string[]} fieldsChanged
 * @property {number|null} rating
 */
import { existsSync, mkdirSync, appendFileSync } from 'fs';
import { join } from 'path';

export function defaultVerdictsDir() {
  return join(process.cwd(), 'runs', 'verdicts');
}

/** @returns {VerdictEntry} */
export function buildVerdict({ traceId, type, outcome, aiDraft, userFinal, fieldsChanged, rating, ts }) {
  return {
    schemaVersion: 1,
    traceId: traceId ?? null,
    ts: ts || new Date().toISOString(),
    type,
    outcome,
    aiDraft,
    userFinal: userFinal ?? null,
    fieldsChanged: Array.isArray(fieldsChanged) ? fieldsChanged : [],
    rating: rating ?? null,
  };
}

/** Mirrors llm-capture.js#appendTrace: path keyed off record.ts. */
export function appendVerdict(verdictsDir, verdict, now = Date.now()) {
  const ts = typeof verdict?.ts === 'string' && verdict.ts.length >= 10 ? verdict.ts : new Date(now).toISOString();
  const ym = ts.slice(0, 7);
  const dd = ts.slice(8, 10);
  const monthDir = join(verdictsDir, ym);
  if (!existsSync(monthDir)) mkdirSync(monthDir, { recursive: true });
  const file = join(monthDir, `${dd}.jsonl`);
  appendFileSync(file, JSON.stringify(verdict) + '\n');
  return file;
}
