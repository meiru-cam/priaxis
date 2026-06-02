import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { rmSync, mkdirSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { serverEmit } from '../bridge/server-emit.js';

let dir;
beforeEach(() => { dir = join(tmpdir(), `se-${Date.now()}-${Math.random().toString(36).slice(2,8)}`); mkdirSync(dir, { recursive: true }); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

describe('serverEmit', () => {
  it('builds a valid record and appends it', () => {
    const seen = new Set();
    const rec = serverEmit(dir, seen, { actor: 'system', entity: { type: 'task', id: 't', name: 'X' }, action: 'completed' });
    expect(rec.schemaVersion).toBe(1);
    expect(rec.actor).toBe('system');
    expect(rec.action).toBe('completed');
    expect(seen.has(rec.id)).toBe(true);
    const month = readdirSync(dir)[0];
    const file = readdirSync(join(dir, month))[0];
    const lines = readFileSync(join(dir, month, file), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]).id).toBe(rec.id);
  });
  it('throws when entity/action are missing', () => {
    expect(() => serverEmit(dir, new Set(), { actor: 'system' })).toThrow();
  });
});
