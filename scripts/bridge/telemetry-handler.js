import { appendEvent } from '../persistence/event-log.js';

const MAX_RECENT_IDS = 1000;

export function makeRecentIdSet() {
  return new Set();
}

function isValid(ev) {
  return ev && typeof ev === 'object'
    && typeof ev.id === 'string'
    && typeof ev.ts === 'string'
    && ev.entity && typeof ev.entity === 'object'
    && typeof ev.action === 'string';
}

/** Pure decision+write. Returns { status, body }. */
export function handleTelemetry(eventsDir, recentIds, ev) {
  if (!isValid(ev)) return { status: 400, body: { error: 'Invalid telemetry event' } };
  if (recentIds.has(ev.id)) return { status: 200, body: { ok: true, deduped: true } };
  appendEvent(eventsDir, ev);
  recentIds.add(ev.id);
  if (recentIds.size > MAX_RECENT_IDS) {
    recentIds.delete(recentIds.values().next().value);
  }
  return { status: 200, body: { ok: true } };
}
