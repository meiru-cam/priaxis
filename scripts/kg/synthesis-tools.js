// scripts/kg/synthesis-tools.js
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

function readJsonl(file) {
  try {
    return readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
  } catch { return []; }
}

function readJsonlRecursive(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...readJsonlRecursive(p));
    else if (name.endsWith('.jsonl')) out.push(...readJsonl(p));
  }
  return out;
}

function isoWeek(ts) {
  const d = new Date(ts);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

export const TOOL_SCHEMAS = [
  { type: 'function', function: {
    name: 'list_recent_cases',
    description: 'Recent verdict-cases and weekly episodes (situation/decision/outcome) from the case bank.',
    parameters: { type: 'object', properties: { weeks: { type: 'number', description: 'lookback window in weeks' } }, required: [] },
  }},
  { type: 'function', function: {
    name: 'search_events',
    description: 'Count behavioural events of a type, bucketed by ISO week.',
    parameters: { type: 'object', properties: {
      type: { type: 'string', description: 'event type, e.g. task.completed' },
      sinceWeeks: { type: 'number' },
    }, required: ['sinceWeeks'] },
  }},
  { type: 'function', function: {
    name: 'get_quests_seasons_habits',
    description: 'Current active seasons, quests, and habits (the user\'s present commitments).',
    parameters: { type: 'object', properties: {}, required: [] },
  }},
  { type: 'function', function: {
    name: 'list_existing_patterns',
    description: 'Existing pattern nodes with their review status — do NOT duplicate confirmed or re-propose rejected ones.',
    parameters: { type: 'object', properties: {}, required: [] },
  }},
];

export function makeToolHandlers({ root, gameState, existingPatterns, weeks = 8 }) {
  const CASES = join(root, 'runs', 'cases', 'index.jsonl');
  const EVENTS = join(root, 'runs', 'events');
  const weeksAgoTs = (w) => Date.now() - w * 7 * 24 * 3600 * 1000;

  return {
    async list_recent_cases({ weeks = 8 } = {}) {
      const cutoff = weeksAgoTs(weeks);
      return readJsonl(CASES)
        .filter((c) => new Date(c.ts || c.date || 0).getTime() >= cutoff)
        .map((c) => ({ id: c.id, kind: c.kind, date: c.date, situation: c.situationText, decision: c.decisionText, outcome: c.outcomeText }))
        .slice(0, 40);
    },
    async search_events({ type, sinceWeeks = 8 } = {}) {
      // On-disk events (runs/events/**/*.jsonl) use top-level `ts` + `type`.
      // (NOT `timestamp` — that's the in-memory gameState event shape.)
      const cutoff = weeksAgoTs(sinceWeeks);
      const ev = readJsonlRecursive(EVENTS)
        .filter((e) => (!type || e.type === type) && new Date(e.ts || e.timestamp || 0).getTime() >= cutoff);
      const byWeek = {};
      for (const e of ev) { const wk = isoWeek(e.ts || e.timestamp); byWeek[wk] = (byWeek[wk] || 0) + 1; }
      return { total: ev.length, byWeek };
    },
    async get_quests_seasons_habits() {
      const g = gameState || {};
      const ent = g.entities || {};
      // Habit completions are NOT in the event stream — they live in each habit's
      // completionHistory ({ 'YYYY-MM-DD': {count, timestamps} }). Surface real
      // adherence here so the agent never infers misses from absent events.
      const sinceDate = new Date(weeksAgoTs(weeks)).toISOString().slice(0, 10);
      const habits = (g.recurring?.habits || []).map((h) => {
        const hist = h.completionHistory || {};
        const days = Object.keys(hist).filter((d) => d >= sinceDate).sort();
        const byWeek = {};
        for (const d of days) { const wk = isoWeek(d); byWeek[wk] = (byWeek[wk] || 0) + 1; }
        return {
          name: h.name,
          frequencyType: h.frequencyType,
          active: h.active !== false,
          completionDaysInWindow: days.length,
          lastCompleted: days.length ? days[days.length - 1] : null,
          byWeek,
        };
      });
      return {
        windowWeeks: weeks,
        seasons: (ent.seasons || []).filter((s) => s.status === 'active').map((s) => ({ name: s.name, category: s.category })),
        quests: (ent.quests || []).filter((q) => q.status === 'active').map((q) => ({ title: q.title, progress: q.progress })),
        habits,
      };
    },
    async list_existing_patterns() {
      return (existingPatterns || [])
        .filter((n) => n.type === 'pattern')
        .map((n) => ({ label: n.label, status: n.status }));
    },
  };
}
