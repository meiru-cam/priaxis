#!/usr/bin/env node
// scripts/agents/fetch-affirmation.js
//
// One-shot daily fetch of louisehay.com's affirmation. Designed to be run
// by pm2 cron_restart so we capture every day's quote regardless of whether
// the web app is opened. Idempotent — if today's (local-date) entry is already
// in the log, getDaily returns the cached value without hitting the network.

import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getDaily, localDateKey } from '../persistence/affirmation-store.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
// __dirname is scripts/agents — repo root is two levels up. Must match
// PROJECT_ROOT in scripts/bridge/mcp-bridge.js so both write the same
// runs/affirmations.jsonl (was '..', which pointed at scripts/).
const PROJECT_ROOT = join(__dirname, '..', '..');
const AFFIRMATION_LOG = join(PROJECT_ROOT, 'runs', 'affirmations.jsonl');
const LOUISE_HAY_URL = 'https://www.louisehay.com/affirmations/';

const today = localDateKey();

try {
  const result = await getDaily({
    today,
    logPath: AFFIRMATION_LOG,
    fetchFn: async () => {
      const r = await fetch(LOUISE_HAY_URL, {
        headers: { 'User-Agent': 'priaxis-bridge/1.0 (personal life-management app)' },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    },
  });
  console.log(`[AFFIRMATION] ${result.date} | source=${result.source} | fromFallback=${result.fromFallback} | "${result.text}"`);
  // Exit codes:
  //   0 — fresh row was scraped + persisted (or today's row was already cached
  //       from an earlier run today).
  //   2 — scrape failed and we returned a synthesized fallback that was NOT
  //       written to the log. Callers (GH Actions, pm2) can treat this as a
  //       partial failure: today's quote is permanently lost unless another
  //       capture path succeeds before louisehay.com rotates.
  process.exit(result.fromFallback ? 2 : 0);
} catch (err) {
  console.error('[AFFIRMATION] fetch failed:', err);
  process.exit(1);
}
