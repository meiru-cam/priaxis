import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { appendEvent } from '../persistence/event-log.js';

let dir;
beforeEach(() => { dir = join(tmpdir(), `evlog-${Date.now()}-${Math.random().toString(36).slice(2,8)}`); mkdirSync(dir, { recursive: true }); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

describe('appendEvent', () => {
  it('writes one JSONL line to YYYY-MM/DD.jsonl derived from record.ts', () => {
    const rec = { id: 'tel_1', ts: '2026-05-22T10:00:00.000Z', action: 'created', entity: { type: 'task', id: 't', name: 'X' } };
    const file = appendEvent(dir, rec);
    expect(file).toBe(join(dir, '2026-05', '22.jsonl'));
    const lines = readFileSync(file, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]).id).toBe('tel_1');
  });
  it('appends a second event to the same day file', () => {
    appendEvent(dir, { id: 'a', ts: '2026-05-22T10:00:00.000Z', action: 'created', entity: {} });
    const file = appendEvent(dir, { id: 'b', ts: '2026-05-22T11:00:00.000Z', action: 'updated', entity: {} });
    expect(readFileSync(file, 'utf8').trim().split('\n')).toHaveLength(2);
  });
  it('falls back to `now` when record.ts is missing', () => {
    const now = Date.UTC(2026, 0, 5, 0, 0, 0);
    const file = appendEvent(dir, { id: 'c', action: 'created', entity: {} }, now);
    expect(existsSync(join(dir, '2026-01', '05.jsonl'))).toBe(true);
    expect(file).toContain('2026-01');
  });
});
