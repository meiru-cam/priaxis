import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildVerdict, appendVerdict } from '../../ai/verdict-log.js';

describe('buildVerdict', () => {
  it('builds a frozen-shape verdict with schemaVersion 1 and the given fields', () => {
    const v = buildVerdict({
      traceId: 't1', type: 'daily', outcome: 'edit',
      aiDraft: { successes: [], mood: 'great' },
      userFinal: { successes: [{ content: 'x', category: 'work' }], mood: 'great' },
      fieldsChanged: ['successes'], rating: 4, ts: '2026-05-25T00:00:00.000Z',
    });
    expect(v.schemaVersion).toBe(1);
    expect(v.traceId).toBe('t1');
    expect(v.outcome).toBe('edit');
    expect(v.type).toBe('daily');
    expect(v.rating).toBe(4);
    expect(v.ts).toBe('2026-05-25T00:00:00.000Z');
  });

  it('defaults ts when omitted and tolerates a null traceId', () => {
    const v = buildVerdict({ traceId: null, type: 'daily', outcome: 'reject', aiDraft: {}, userFinal: null, fieldsChanged: [], rating: null });
    expect(typeof v.ts).toBe('string');
    expect(v.traceId).toBeNull();
  });
});

describe('appendVerdict', () => {
  let dir;
  beforeEach(() => {
    dir = join(tmpdir(), `verdicts-test-${Date.now()}-${Math.random()}`);
    mkdirSync(dir, { recursive: true });
  });

  it('appends one JSONL line under YYYY-MM/DD.jsonl keyed off ts', () => {
    const v = buildVerdict({ traceId: 't1', type: 'daily', outcome: 'accept', aiDraft: {}, userFinal: {}, fieldsChanged: [], rating: null, ts: '2026-05-25T12:00:00.000Z' });
    const file = appendVerdict(dir, v);
    expect(file).toBe(join(dir, '2026-05', '25.jsonl'));
    const line = readFileSync(file, 'utf8').trim();
    expect(JSON.parse(line).traceId).toBe('t1');
    rmSync(dir, { recursive: true, force: true });
  });
});
