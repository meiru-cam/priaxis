/**
 * Pure per-entity mutation application for bridge-authoritative sync.
 * Caller (the Express route) owns dedupe, persistence, and SSE broadcast.
 *
 * Version is a sync cursor, NOT a CAS lock: authority partition guarantees the
 * origin only writes its own fields, so a stale baseVersion is still safe to
 * merge — we apply and flag `wasStale` for logging rather than rejecting.
 */
import { ENTITY_PATHS, checkPartition, isAgentOrigin } from './partition-table.js';

function getCollection(state, kind) {
  const path = ENTITY_PATHS[kind];
  if (!path) return null;
  let cur = state;
  for (let i = 0; i < path.length - 1; i++) {
    if (!cur[path[i]]) cur[path[i]] = {};
    cur = cur[path[i]];
  }
  const leaf = path[path.length - 1];
  if (!Array.isArray(cur[leaf])) cur[leaf] = [];
  return cur[leaf];
}

/** Bump (or initialise) the per-entity sync cursor. Returns the new version. */
export function bumpSyncMeta(syncMeta, id, origin, now) {
  const v = (syncMeta[id]?.version || 0) + 1;
  syncMeta[id] = { version: v, updatedAt: now, lastWriter: origin };
  return v;
}

/** Remove an entity's sync cursor and record a tombstone. Returns the tombstone version. */
export function makeTombstone(syncMeta, tombstones, id, now) {
  const v = (syncMeta[id]?.version || 0) + 1;
  delete syncMeta[id];
  tombstones[id] = { id, deletedAt: now, version: v };
  return v;
}

/**
 * @param {{state:object, syncMeta:object, tombstones:object}} ctx  mutated in place
 * @param {{entity:string,id:string|null,op:string,args?:object,origin?:string,baseVersion?:number|null}} m
 * @param {{now?:string, idFn?:()=>string}} [opts]
 */
export function applyMutation(ctx, m, opts = {}) {
  if (!m || typeof m !== 'object') return { ok: false, error: 'invalid_mutation' };
  const now = opts.now || new Date().toISOString();
  const idFn = opts.idFn || (() => `${m.entity}_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`);
  const { entity: kind, op, origin = 'user', baseVersion = null } = m;
  const args = m.args || {};

  const coll = getCollection(ctx.state, kind);
  if (!coll) return { ok: false, error: 'unknown_entity_kind', kind };

  if (op === 'create') {
    if (isAgentOrigin(origin)) return { ok: false, error: 'agent_cannot_create' };
    // Tombstone wins: never resurrect a deleted id via an explicit-id create.
    if (m.id && ctx.tombstones[m.id]) return { ok: true, skipped: 'tombstoned' };
    if (m.id && coll.some((e) => e.id === m.id)) return { ok: true, skipped: 'already_exists' };
    const part = checkPartition(kind, origin, Object.keys(args));
    if (!part.ok) return { ok: false, error: 'partition_violation', offending: part.offending };
    const id = m.id || idFn();
    coll.push({ id, ...args });
    const version = bumpSyncMeta(ctx.syncMeta, id, origin, now);
    return { ok: true, id, version };
  }

  if (op === 'delete') {
    if (isAgentOrigin(origin)) return { ok: false, error: 'agent_cannot_delete' };
    const idx = coll.findIndex((e) => e.id === m.id);
    if (idx === -1) return { ok: true, skipped: 'target_missing' };
    coll.splice(idx, 1);
    const version = makeTombstone(ctx.syncMeta, ctx.tombstones, m.id, now);
    return { ok: true, id: m.id, version };
  }

  // update (and complete/lock/unlock, treated as plain field-merges)
  const part = checkPartition(kind, origin, Object.keys(args));
  if (!part.ok) return { ok: false, error: 'partition_violation', offending: part.offending };

  const entity = coll.find((e) => e.id === m.id);
  if (!entity) return { ok: true, skipped: 'target_missing' };

  const current = ctx.syncMeta[m.id]?.version || 0;
  const wasStale = baseVersion != null && baseVersion < current;
  Object.assign(entity, args);
  const version = bumpSyncMeta(ctx.syncMeta, m.id, origin, now);
  return { ok: true, id: m.id, version, ...(wasStale ? { wasStale: true } : {}) };
}
