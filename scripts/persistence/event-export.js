/**
 * Event export — DEMOTED reconciliation backstop for the in-memory event rings.
 *
 * The permanent telemetry corpus is now written synchronously by `recordEvent`
 * (frontend) / `serverEmit` (bridge) → `POST /api/telemetry` → `appendEvent`
 * (scripts/persistence/event-log.js, monthly-partitioned runs/events/YYYY-MM/DD.jsonl).
 * `flushFromBridgeState` is NO LONGER auto-invoked on state push (that would
 * double-log, since the rings and recordEvent mint independent ids); it survives
 * only as a manual reconciliation utility. The flat-path read bug it had after the
 * #61 nested-AppState refactor is fixed (reads gameState.execution.events; taskLogs
 * was dropped at v24).
 *
 * Sources it normalizes (manual use only): gameStore execution.events and
 * planner eventStream. Dedup is per-day by event `id`.
 *
 * Retention: OFF by default. `EVENTS_RETENTION_DAYS` (0/unset ⇒ never delete;
 * positive ⇒ prune older than N days). `sweepOldFiles` is monthly-subdir aware
 * (YYYY-MM/DD.jsonl) and still tolerates legacy flat YYYY-MM-DD.jsonl files.
 * Called on bridge boot + once per 24h (no-op when retention is off).
 *
 * Tests: scripts/__tests__/event-export.test.mjs
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  appendFileSync,
  readdirSync,
  statSync,
  unlinkSync,
} from 'fs';
import { join } from 'path';

const RETENTION_DAYS = Number(process.env.EVENTS_RETENTION_DAYS) || 0;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
const DAY_FILE_RE = /^(\d{4})-(\d{2})-(\d{2})\.jsonl$/;
const MONTH_DIR_RE = /^(\d{4}-\d{2})$/;
const DAY_PART_RE = /^(\d{2})\.jsonl$/;

function dayKey(iso) {
  if (typeof iso !== 'string' || iso.length < 10) return null;
  return iso.slice(0, 10);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function taskLogDedupKey(log) {
  const id = log?.task?.id ?? '?';
  return `tl:${log?.type ?? '?'}:${id}:${log?.timestamp ?? '?'}`;
}

function loadDayDedupSet(filePath) {
  if (!existsSync(filePath)) return new Set();
  try {
    const lines = readFileSync(filePath, 'utf8').split('\n');
    const seen = new Set();
    for (const line of lines) {
      if (!line) continue;
      try {
        const r = JSON.parse(line);
        if (r?.dedupKey) seen.add(r.dedupKey);
      } catch {
        // Skip malformed lines — keep going.
      }
    }
    return seen;
  } catch {
    return new Set();
  }
}

function gameEventRecord(ev) {
  return {
    ts: ev.timestamp,
    store: 'gameStore',
    type: ev.type,
    entity: ev.entity,
    details: ev.details,
    dedupKey: ev.id,
  };
}

function plannerEventRecord(ev) {
  return {
    ts: ev.timestamp,
    store: 'plannerStore',
    type: ev.type,
    entity: ev.entity,
    payload: ev.payload,
    metadata: ev.metadata,
    dedupKey: ev.id,
  };
}

function taskLogRecord(log) {
  return {
    ts: log.timestamp,
    store: 'taskLogs',
    type: log.type,
    entity: { type: 'task', id: log.task?.id, name: log.task?.name },
    details: log.details,
    dedupKey: taskLogDedupKey(log),
  };
}

/**
 * Append fresh events to today's (and any older day's) JSONL files.
 *
 * @param {string} eventsDir absolute path to runs/events/
 * @param {object} sources { gameStoreEvents?, taskLogs?, plannerEventStream? }
 * @returns {{ totalAppended: number, daysWritten: number }}
 */
export function flushEvents(eventsDir, sources = {}) {
  const gameStoreEvents = Array.isArray(sources.gameStoreEvents) ? sources.gameStoreEvents : [];
  const taskLogs = Array.isArray(sources.taskLogs) ? sources.taskLogs : [];
  const plannerEventStream = Array.isArray(sources.plannerEventStream) ? sources.plannerEventStream : [];

  if (gameStoreEvents.length + taskLogs.length + plannerEventStream.length === 0) {
    return { totalAppended: 0, daysWritten: 0 };
  }

  mkdirSync(eventsDir, { recursive: true });

  /** @type {Map<string, object[]>} day → records */
  const byDay = new Map();
  const push = (record) => {
    const day = dayKey(record.ts);
    if (!day) return;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(record);
  };

  for (const ev of gameStoreEvents) {
    if (!isPlainObject(ev) || !ev.id || !ev.timestamp) continue;
    push(gameEventRecord(ev));
  }
  for (const ev of plannerEventStream) {
    if (!isPlainObject(ev) || !ev.id || !ev.timestamp) continue;
    push(plannerEventRecord(ev));
  }
  for (const log of taskLogs) {
    if (!isPlainObject(log) || !log.timestamp) continue;
    push(taskLogRecord(log));
  }

  let totalAppended = 0;
  let daysWritten = 0;
  for (const [day, records] of byDay) {
    const filePath = join(eventsDir, `${day}.jsonl`);
    const seen = loadDayDedupSet(filePath);
    const fresh = records.filter((r) => r.dedupKey && !seen.has(r.dedupKey));
    if (fresh.length === 0) continue;
    const payload = fresh.map((r) => JSON.stringify(r)).join('\n') + '\n';
    appendFileSync(filePath, payload);
    totalAppended += fresh.length;
    daysWritten++;
  }

  return { totalAppended, daysWritten };
}

/**
 * Delete day files older than RETENTION_DAYS. Idempotent — running twice
 * with no time elapsed produces { removed: 0 }.
 *
 * @param {string} eventsDir absolute path to runs/events/
 * @param {number} [now] epoch ms — overridable for tests
 * @returns {{ removed: number }}
 */
export function sweepOldFiles(eventsDir, now = Date.now()) {
  if (RETENTION_DAYS <= 0) return { removed: 0 };
  if (!existsSync(eventsDir)) return { removed: 0 };
  const cutoff = now - RETENTION_MS;
  let removed = 0;

  for (const name of readdirSync(eventsDir)) {
    const fullPath = join(eventsDir, name);

    // Monthly subdir layout: YYYY-MM/DD.jsonl
    if (MONTH_DIR_RE.test(name)) {
      let isDir = false;
      try {
        isDir = statSync(fullPath).isDirectory();
      } catch {
        continue;
      }
      if (!isDir) continue;
      const ym = name; // e.g. "2024-01"
      for (const dayFile of readdirSync(fullPath)) {
        const dayMatch = dayFile.match(DAY_PART_RE);
        if (!dayMatch) continue;
        const [, dd] = dayMatch;
        const [y, m] = ym.split('-');
        const dayMs = Date.UTC(Number(y), Number(m) - 1, Number(dd));
        if (Number.isNaN(dayMs)) continue;
        if (dayMs < cutoff) {
          try {
            unlinkSync(join(fullPath, dayFile));
            removed++;
          } catch {
            // Skip files we can't delete; keep going.
          }
        }
      }
      continue;
    }

    // Legacy flat layout: YYYY-MM-DD.jsonl
    const match = name.match(DAY_FILE_RE);
    if (!match) continue;
    const [, y, m, d] = match;
    const dayMs = Date.UTC(Number(y), Number(m) - 1, Number(d));
    if (Number.isNaN(dayMs)) continue;
    if (dayMs < cutoff) {
      try {
        unlinkSync(fullPath);
        removed++;
      } catch {
        // Skip files we can't delete; keep going.
      }
    }
  }
  return { removed };
}

/**
 * Convenience wrapper: pull the three event arrays from a gameState +
 * plannerSnapshot pair and call flushEvents. Mirrors what mcp-bridge.js
 * holds in memory after `/api/game/state` and `/api/state/push`.
 */
export function flushFromBridgeState(eventsDir, { gameState, lastAppState } = {}) {
  return flushEvents(eventsDir, {
    gameStoreEvents: gameState?.execution?.events,
    taskLogs: undefined, // dropped at v24
    plannerEventStream: lastAppState?.planner?.eventStream,
  });
}
