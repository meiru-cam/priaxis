import { describe, it, expect } from 'vitest';
import { applyMutation, bumpSyncMeta, makeTombstone } from '../bridge/mutation-core.js';

function freshCtx() {
  return {
    state: { entities: { seasons: [], quests: [{ id: 'q1', title: 'Ship it', status: 'active' }], tasks: [] }, recurring: { habits: [] } },
    syncMeta: { q1: { version: 3, updatedAt: '2026-05-01T00:00:00.000Z', lastWriter: 'user' } },
    tombstones: {},
  };
}

const NOW = '2026-05-24T12:00:00.000Z';

describe('applyMutation — create', () => {
  it('user creates a quest, assigns id + version 1', () => {
    const ctx = freshCtx();
    const r = applyMutation(ctx, { entity: 'quest', id: null, op: 'create', args: { title: 'New', status: 'active' }, origin: 'user' }, { now: NOW, idFn: () => 'q2' });
    expect(r.ok).toBe(true);
    expect(r.id).toBe('q2');
    expect(r.version).toBe(1);
    expect(ctx.state.entities.quests.find((q) => q.id === 'q2').title).toBe('New');
    expect(ctx.syncMeta.q2).toEqual({ version: 1, updatedAt: NOW, lastWriter: 'user' });
  });

  it('rejects an agent attempting to create a core entity', () => {
    const ctx = freshCtx();
    const r = applyMutation(ctx, { entity: 'quest', id: null, op: 'create', args: { title: 'X' }, origin: 'agent:controller' }, { now: NOW });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('agent_cannot_create');
  });
});

describe('applyMutation — update + partition', () => {
  it('user updates a user-owned field, bumps version', () => {
    const ctx = freshCtx();
    const r = applyMutation(ctx, { entity: 'quest', id: 'q1', op: 'update', args: { title: 'Renamed' }, origin: 'user', baseVersion: 3 }, { now: NOW });
    expect(r.ok).toBe(true);
    expect(r.version).toBe(4);
    expect(ctx.state.entities.quests[0].title).toBe('Renamed');
    expect(ctx.syncMeta.q1.lastWriter).toBe('user');
  });

  it('agent writing lockState succeeds and does NOT clobber user content (no-clobber)', () => {
    const ctx = freshCtx();
    applyMutation(ctx, { entity: 'quest', id: 'q1', op: 'update', args: { lockState: 'locked', lockReason: 'distractor' }, origin: 'agent:controller', baseVersion: 3 }, { now: NOW });
    const q = ctx.state.entities.quests[0];
    expect(q.lockState).toBe('locked');
    expect(q.title).toBe('Ship it'); // user content untouched
  });

  it('rejects a cross-domain field write (user touching lockState)', () => {
    const ctx = freshCtx();
    const r = applyMutation(ctx, { entity: 'quest', id: 'q1', op: 'update', args: { title: 'ok', lockState: 'locked' }, origin: 'user', baseVersion: 3 }, { now: NOW });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('partition_violation');
    expect(r.offending).toEqual(['lockState']);
    expect(ctx.state.entities.quests[0].title).toBe('Ship it'); // not applied
  });

  it('applies a stale-baseVersion update anyway (partition makes it safe) and flags wasStale', () => {
    const ctx = freshCtx();
    const r = applyMutation(ctx, { entity: 'quest', id: 'q1', op: 'update', args: { title: 'Late' }, origin: 'user', baseVersion: 1 }, { now: NOW });
    expect(r.ok).toBe(true);
    expect(r.wasStale).toBe(true);
    expect(r.version).toBe(4);
  });

  it('no-ops (skipped) when the target entity is gone', () => {
    const ctx = freshCtx();
    const r = applyMutation(ctx, { entity: 'quest', id: 'ghost', op: 'update', args: { title: 'x' }, origin: 'user', baseVersion: 1 }, { now: NOW });
    expect(r).toEqual({ ok: true, skipped: 'target_missing' });
  });
});

describe('applyMutation — delete', () => {
  it('user delete removes the entity and writes a tombstone; agent delete is rejected', () => {
    const ctx = freshCtx();
    const ok = applyMutation(ctx, { entity: 'quest', id: 'q1', op: 'delete', origin: 'user', baseVersion: 3 }, { now: NOW });
    expect(ok.ok).toBe(true);
    expect(ctx.state.entities.quests.find((q) => q.id === 'q1')).toBeUndefined();
    expect(ctx.tombstones.q1).toEqual({ id: 'q1', deletedAt: NOW, version: 4 });

    const ctx2 = freshCtx();
    const bad = applyMutation(ctx2, { entity: 'quest', id: 'q1', op: 'delete', origin: 'agent:controller', baseVersion: 3 }, { now: NOW });
    expect(bad.ok).toBe(false);
    expect(bad.error).toBe('agent_cannot_delete');
  });
});

describe('applyMutation — tombstone guard', () => {
  it('does not resurrect a tombstoned id on create with an explicit id', () => {
    const ctx = freshCtx();
    ctx.tombstones.q9 = { id: 'q9', deletedAt: '2026-05-02T00:00:00.000Z', version: 5 };
    const r = applyMutation(ctx, { entity: 'quest', id: 'q9', op: 'create', args: { title: 'Zombie' }, origin: 'user' }, { now: NOW });
    expect(r).toEqual({ ok: true, skipped: 'tombstoned' });
    expect(ctx.state.entities.quests.find((q) => q.id === 'q9')).toBeUndefined();
  });
});

describe('applyMutation — bad input', () => {
  it('rejects an unknown entity kind', () => {
    const ctx = freshCtx();
    const r = applyMutation(ctx, { entity: 'widget', id: 'w1', op: 'update', args: {}, origin: 'user' }, { now: NOW });
    expect(r.ok).toBe(false);
    expect(r.error).toBe('unknown_entity_kind');
  });

  it('returns an error (does not throw) for a null/non-object mutation', () => {
    const ctx = freshCtx();
    expect(applyMutation(ctx, null, { now: NOW })).toEqual({ ok: false, error: 'invalid_mutation' });
    expect(applyMutation(ctx, 42, { now: NOW })).toEqual({ ok: false, error: 'invalid_mutation' });
  });
});

describe('applyMutation — duplicate create guard', () => {
  it('does not duplicate a live entity on create with an existing explicit id', () => {
    const ctx = freshCtx(); // freshCtx() already contains quest q1
    const r = applyMutation(ctx, { entity: 'quest', id: 'q1', op: 'create', args: { title: 'Dup' }, origin: 'user' }, { now: NOW });
    expect(r).toEqual({ ok: true, skipped: 'already_exists' });
    expect(ctx.state.entities.quests.filter((q) => q.id === 'q1')).toHaveLength(1);
  });
});

describe('bumpSyncMeta / makeTombstone (helpers for legacy routes)', () => {
  it('bumpSyncMeta increments version and stamps writer/time', () => {
    const syncMeta = { q1: { version: 3, updatedAt: '2026-05-01T00:00:00.000Z', lastWriter: 'user' } };
    const v = bumpSyncMeta(syncMeta, 'q1', 'user', NOW);
    expect(v).toBe(4);
    expect(syncMeta.q1).toEqual({ version: 4, updatedAt: NOW, lastWriter: 'user' });
  });

  it('bumpSyncMeta starts a brand-new id at version 1', () => {
    const syncMeta = {};
    expect(bumpSyncMeta(syncMeta, 'new', 'user', NOW)).toBe(1);
  });

  it('makeTombstone removes syncMeta and records a tombstone with the next version', () => {
    const syncMeta = { q1: { version: 3, updatedAt: NOW, lastWriter: 'user' } };
    const tombstones = {};
    const v = makeTombstone(syncMeta, tombstones, 'q1', NOW);
    expect(v).toBe(4);
    expect(syncMeta.q1).toBeUndefined();
    expect(tombstones.q1).toEqual({ id: 'q1', deletedAt: NOW, version: 4 });
  });
});
