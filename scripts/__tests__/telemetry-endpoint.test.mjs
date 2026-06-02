import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { rmSync, mkdirSync, readdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { handleTelemetry, makeRecentIdSet } from '../bridge/telemetry-handler.js';

let dir;
beforeEach(() => { dir = join(tmpdir(), `tel-${Date.now()}-${Math.random().toString(36).slice(2,8)}`); mkdirSync(dir, { recursive: true }); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

describe('handleTelemetry', () => {
  it('rejects an invalid event', () => {
    const r = handleTelemetry(dir, makeRecentIdSet(), { not: 'valid' });
    expect(r.status).toBe(400);
  });
  it('appends a valid event and reports ok', () => {
    const seen = makeRecentIdSet();
    const ev = { schemaVersion: 1, id: 'tel_x', ts: '2026-05-22T00:00:00.000Z', seq: 0, actor: 'user', entity: { type: 'task', id: 't', name: 'X' }, action: 'created' };
    const r = handleTelemetry(dir, seen, ev);
    expect(r.status).toBe(200);
    expect(existsSync(join(dir, '2026-05'))).toBe(true);
  });
  it('dedupes a repeated id without re-appending', () => {
    const seen = makeRecentIdSet();
    const ev = { schemaVersion: 1, id: 'dup', ts: '2026-05-22T00:00:00.000Z', seq: 0, actor: 'user', entity: { type: 'task', id: 't', name: 'X' }, action: 'created' };
    handleTelemetry(dir, seen, ev);
    const r2 = handleTelemetry(dir, seen, ev);
    expect(r2.body.deduped).toBe(true);
    const files = readdirSync(join(dir, '2026-05'));
    const lines = readFileSync(join(dir, '2026-05', files[0]), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(1);
  });
});
