// scripts/memory/build-cases.js
// Builds CaseRecords from the runs/ corpora. Pure builders here; CLI/IO appended below.
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { embed as ollamaEmbed, getEmbedConfig } from './embed.js';
import { readCasesFile, readMeta, writeIndex } from './index-store.js';

/**
 * @typedef {Object} CaseRecord
 * @property {string} id              // `verdict:<traceId>` | `episode:<weekStart>`
 * @property {'verdict'|'episode'} kind
 * @property {string} date            // YYYY-MM-DD (day for daily, week-start for weekly)
 * @property {'daily'|'weekly'} period
 * @property {string} situationText
 * @property {string} [decisionText]
 * @property {string} [outcomeText]
 * @property {{valueTags?:string[],questIds?:string[],traceId?:(string|null),outcome?:('accept'|'edit'|'reject'),satisfaction?:(number|null),questDelta?:(number|null)}} meta
 * @property {number[]|null} embedding
 * @property {string} embedModel
 * @property {string} ts
 */

const EMPTY_EMBED_MODEL = '';

// Copied from scripts/training/export-review-pairs.ts (renderPrompt is private there).
export function renderPrompt(input) {
  if (!input) return '';
  const sys = input.systemPrompt ? `${input.systemPrompt}\n\n` : '';
  const msgs = (input.messages ?? []).map((m) => m.content).join('\n');
  return `${sys}${msgs}`.trim();
}

function renderDecision(v) {
  const x = v.outcome === 'accept' ? v.aiDraft : (v.userFinal ?? v.aiDraft);
  if (x && typeof x === 'object') {
    const o = x;
    if ('challenges' in o || 'nextWeekAdjustments' in o) {
      return [`Challenges: ${o.challenges ?? ''}`, `Next week: ${o.nextWeekAdjustments ?? ''}`].join('\n').trim();
    }
    if ('successes' in o) {
      const lines = (o.successes ?? []).map((s) => `- ${s.content ?? s}`).join('\n');
      return lines.trim();
    }
  }
  return typeof x === 'string' ? x : JSON.stringify(x ?? '');
}

function satisfactionOf(v) {
  const uf = v.userFinal && typeof v.userFinal === 'object' ? v.userFinal.satisfaction : undefined;
  const ad = v.aiDraft && typeof v.aiDraft === 'object' ? v.aiDraft.satisfaction : undefined;
  return uf ?? ad ?? v.rating ?? null;
}

/** @returns {CaseRecord[]} */
export function buildVerdictCases(verdicts, traces) {
  const traceById = new Map();
  for (const t of traces) if (t.traceId) traceById.set(t.traceId, t);

  const latest = new Map();
  for (const v of verdicts) {
    const key = v.traceId ?? `orphan:${v.ts}`;
    const prev = latest.get(key);
    if (!prev || v.ts > prev.ts) latest.set(key, v);
  }

  const out = [];
  for (const v of latest.values()) {
    const trace = v.traceId ? traceById.get(v.traceId) : undefined;
    const id = `verdict:${v.traceId ?? v.ts}`;
    const situationText = trace
      ? renderPrompt(trace.input)
      : renderDecision({ ...v, outcome: 'accept' });
    out.push({
      id, kind: 'verdict', date: (v.ts || '').slice(0, 10), period: v.type === 'weekly' ? 'weekly' : 'daily',
      situationText, decisionText: renderDecision(v),
      meta: { traceId: v.traceId ?? null, outcome: v.outcome, satisfaction: satisfactionOf(v) },
      embedding: null, embedModel: EMPTY_EMBED_MODEL, ts: v.ts,
    });
  }
  return out;
}

// ISO-week Monday (YYYY-MM-DD) for a timestamp.
export function isoWeekStart(ts) {
  const d = new Date(ts);
  const day = d.getUTCDay();
  const diff = day === 0 ? 6 : day - 1;
  d.setUTCDate(d.getUTCDate() - diff);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

/** @returns {CaseRecord[]} */
export function buildWeeklyEpisodes(events) {
  const weeks = new Map();
  for (const e of events) {
    if (e.type !== 'task.completed' && e.type !== 'quest.progress_updated') continue;
    const wk = isoWeekStart(e.ts);
    if (!weeks.has(wk)) weeks.set(wk, { tasks: [], quests: new Map() });
    const bucket = weeks.get(wk);
    if (e.type === 'task.completed') {
      const name = e.entity?.name;
      if (name) bucket.tasks.push(name);
    } else {
      const id = e.entity?.id;
      const prog = e.payload?.autoProgress ?? 0;
      if (!id) continue;
      const q = bucket.quests.get(id) || { name: e.entity?.name || id, first: prog, last: prog };
      q.last = prog;
      bucket.quests.set(id, q);
    }
  }

  const out = [];
  for (const [wk, b] of weeks) {
    const questLines = [...b.quests.values()].map((q) => `${q.name}: +${q.last - q.first}%`);
    const questDelta = [...b.quests.values()].reduce((s, q) => s + (q.last - q.first), 0);
    const situationText = [
      b.tasks.length ? `Completed: ${b.tasks.join(', ')}` : '',
      questLines.length ? `Quest progress: ${questLines.join('; ')}` : '',
    ].filter(Boolean).join('\n').trim();
    out.push({
      id: `episode:${wk}`, kind: 'episode', date: wk, period: 'weekly',
      situationText, outcomeText: questLines.length ? `Net quest progress: ${questLines.join('; ')}` : '',
      meta: { questIds: [...b.quests.keys()], questDelta },
      embedding: null, embedModel: EMPTY_EMBED_MODEL, ts: wk,
    });
  }
  return out;
}

// --- IO + CLI ---

// Recursive JSONL reader — handles BOTH month-subdir (verdicts/llm-calls) and
// flat (events) layouts; copied from export-review-pairs.ts.
function readJsonlRecursive(rootDir) {
  if (!existsSync(rootDir)) return [];
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.jsonl')) {
        for (const line of readFileSync(p, 'utf8').split('\n')) {
          const s = line.trim();
          if (s) { try { out.push(JSON.parse(s)); } catch { /* skip */ } }
        }
      }
    }
  };
  walk(rootDir);
  return out;
}

function embedInput(c) {
  return [c.situationText, c.decisionText, c.outcomeText].filter(Boolean).join('\n');
}

/**
 * @param {{root:string, embedFn?:Function, embedModel?:string, dim?:number}} opts
 */
export async function runBuild({ root, embedFn, embedModel, dim } = {}) {
  const cfg = getEmbedConfig();
  const model = embedModel || cfg.model;
  const dimension = dim || cfg.dim;
  const embed = embedFn || ollamaEmbed;

  const verdicts = readJsonlRecursive(join(root, 'runs', 'verdicts'));
  const traces = readJsonlRecursive(join(root, 'runs', 'llm-calls'));
  const events = readJsonlRecursive(join(root, 'runs', 'events')).sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));

  const fresh = [...buildVerdictCases(verdicts, traces), ...buildWeeklyEpisodes(events)];

  const casesDir = join(root, 'runs', 'cases');
  const indexPath = join(casesDir, 'index.jsonl');
  const prevMeta = readMeta(casesDir);
  const modelChanged = !prevMeta || prevMeta.model !== model;
  const prevById = new Map(readCasesFile(indexPath).map((c) => [c.id, c]));

  const stats = { total: fresh.length, embedded: 0, reused: 0, embedFailures: 0, orphanVerdicts: 0 };
  const toEmbed = [];
  for (const c of fresh) {
    const prev = prevById.get(c.id);
    if (!modelChanged && prev && prev.embedding && prev.embedModel === model) {
      c.embedding = prev.embedding; c.embedModel = model; stats.reused++;
    } else {
      toEmbed.push(c);
    }
    if (c.id.startsWith('verdict:') && c.meta.traceId === null) stats.orphanVerdicts++;
  }

  if (toEmbed.length) {
    const vectors = await embed(toEmbed.map(embedInput));
    toEmbed.forEach((c, i) => {
      const v = vectors[i];
      if (v) { c.embedding = v; c.embedModel = model; stats.embedded++; }
      else { c.embedding = null; c.embedModel = ''; stats.embedFailures++; }
    });
  }

  writeIndex(casesDir, fresh, { model, dim: dimension });
  return stats;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runBuild({ root: process.cwd() })
    .then((stats) => console.log('[build-cases]', JSON.stringify(stats)))
    .catch((err) => { console.error('[build-cases] failed:', err); process.exit(1); });
}
