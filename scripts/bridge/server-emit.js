import { appendEvent } from '../persistence/event-log.js';

let _seq = 0;
function buildServerEvent({ actor, entity, action, diff, snapshot, provenance, meta }) {
  if (!entity || typeof entity !== 'object' || typeof action !== 'string') {
    throw new Error('server-emit: entity and action are required');
  }
  const ts = new Date().toISOString();
  return {
    schemaVersion: 1,
    id: `tel_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
    ts, seq: _seq++,
    actor: actor || 'system',
    entity, action,
    ...(diff ? { diff } : {}),
    ...(snapshot !== undefined ? { snapshot } : {}),
    ...(provenance ? { provenance } : {}),
    ...(meta ? { meta } : {}),
  };
}

/** Build + append a canonical event server-side. Returns the record. */
export function serverEmit(eventsDir, recentIds, input) {
  const record = buildServerEvent(input);
  appendEvent(eventsDir, record);
  if (recentIds && typeof recentIds.add === 'function') recentIds.add(record.id);
  return record;
}
