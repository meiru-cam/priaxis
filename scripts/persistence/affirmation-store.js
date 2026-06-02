// scripts/persistence/affirmation-store.js
//
// Pure, Express-free logic for the daily-affirmation pipeline.
// - parseAffirmationFromHtml(html): extract today's quote text from louisehay.com HTML
// - readLog(path) / appendEntry(path, entry): JSONL append-only persistence
// - getDaily({today, logPath, fetchFn, now}): top-level "give me today's affirmation"
// - selectFallback({log, seed}): random pick from log (preferred) or seed (last resort)
// - COLD_START_SEED: 5 baked-in sentences, attribution-free fallback when log is empty AND scrape fails

import { existsSync, readFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Local-time YYYY-MM-DD — the single source of truth for "what day is it"
 * across the affirmation pipeline (cron fetcher, bridge route, startup
 * catch-up). Anchoring on local date (not UTC) keeps the bridge in lockstep
 * with the frontend's `localTodayKey` and stays correct across timezone
 * changes: "today" always follows the device's current local date.
 */
export function localDateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const COLD_START_SEED = [
  'I am exactly where I need to be.',
  'I am who I am and this is enough.',
  'I trust myself to figure this out.',
  'I am allowed to rest and still be enough.',
  'What I need is already on its way.',
];

// The page renders today's quote inside <div class="da-quote">…</div>
// (sibling to <div class="da-header">Daily Positive Affirmation…</div> and <div class="da-date">…</div>).
const DA_QUOTE_RE = /<div\s+class="da-quote"\s*>([\s\S]*?)<\/div>/i;

export function parseAffirmationFromHtml(html) {
  if (!html || typeof html !== 'string') return null;
  const match = html.match(DA_QUOTE_RE);
  if (!match) return null;
  const text = match[1].replace(/\s+/g, ' ').trim();
  if (text.length < 4) return null;
  return text;
}

export function readLog(logPath) {
  if (!existsSync(logPath)) return [];
  const raw = readFileSync(logPath, 'utf8');
  const out = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      const parsed = JSON.parse(line);
      if (parsed && typeof parsed === 'object' && parsed.date && parsed.text) {
        out.push(parsed);
      }
    } catch {
      // skip malformed
    }
  }
  return out;
}

export function appendEntry(logPath, entry) {
  mkdirSync(dirname(logPath), { recursive: true });
  appendFileSync(logPath, JSON.stringify(entry) + '\n', 'utf8');
}

export function selectFallback({ log, seed }) {
  if (Array.isArray(log) && log.length > 0) {
    const pick = log[Math.floor(Math.random() * log.length)];
    return {
      text: pick.text,
      source: pick.source || 'louisehay.com',
      originalDate: pick.date,
      fromFallback: true,
    };
  }
  const pickedSeed = seed[Math.floor(Math.random() * seed.length)];
  return {
    text: pickedSeed,
    source: 'seed',
    fromFallback: true,
  };
}

/**
 * @param {object} args
 * @param {string} args.today           YYYY-MM-DD
 * @param {string} args.logPath         absolute path to affirmations.jsonl
 * @param {function} args.fetchFn       async () => string (HTML body)
 * @param {function} [args.now]         () => ISO timestamp
 * @returns {{date, text, source, originalDate?, fromFallback}}
 */
export async function getDaily({ today, logPath, fetchFn, now = () => new Date().toISOString() }) {
  const log = readLog(logPath);

  const cached = log.find(e => e.date === today);
  if (cached) {
    return {
      date: cached.date,
      text: cached.text,
      source: cached.source || 'louisehay.com',
      fromFallback: false,
    };
  }

  try {
    const html = await fetchFn();
    const text = parseAffirmationFromHtml(html);
    if (text) {
      // TOCTOU re-check: another writer (concurrent pm2 cron, GH Action sync,
      // bridge startup catch-up) may have appended while we were scraping.
      // Re-reading is cheap and prevents duplicate rows for the same date.
      const fresh = readLog(logPath);
      const stillMissing = !fresh.some(e => e.date === today);
      if (stillMissing) {
        appendEntry(logPath, { date: today, text, source: 'louisehay.com', fetchedAt: now() });
      }
      return { date: today, text, source: 'louisehay.com', fromFallback: false };
    }
  } catch {
    // network/HTTP error — fall through
  }

  const fb = selectFallback({ log, seed: COLD_START_SEED });
  return { date: today, ...fb };
}
