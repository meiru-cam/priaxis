import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildTrace, appendTrace } from '../../ai/llm-capture.js';

describe('buildTrace', () => {
  it('produces a frozen-shape trace with verdict:null and provider deepseek', () => {
    const t = buildTrace({
      traceId: 'tid', agent: 'review-agent:daily', model: 'deepseek-chat',
      input: { messages: [{ role: 'user', content: 'q' }] },
      steps: [{ index: 0, requestMessages: [], responseText: 'a', toolCalls: [], finishReason: 'stop', usage: { promptTokens: 1, completionTokens: 2 }, latencyMs: 5 }],
      output: { text: 'a' }, durationMs: 9,
    });
    expect(t.schemaVersion).toBe(1);
    expect(t.provider).toBe('deepseek');
    expect(t.verdict).toBeNull();
    expect(t.traceId).toBe('tid');
    expect(typeof t.ts).toBe('string');
    expect(t).not.toHaveProperty('langfuseTraceId');
  });

  it('includes langfuseTraceId only when given', () => {
    const t = buildTrace({ traceId: 'x', agent: 'a', model: 'm', input: {}, steps: [], output: {}, durationMs: 0, langfuseTraceId: 'lf' });
    expect(t.langfuseTraceId).toBe('lf');
  });
});

describe('appendTrace', () => {
  let dir;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'llm-calls-')); });

  it('writes one JSONL line to YYYY-MM/DD.jsonl keyed off trace.ts', () => {
    const trace = buildTrace({ traceId: 't', agent: 'a', model: 'm', input: {}, steps: [], output: {}, durationMs: 0 });
    trace.ts = '2026-05-23T10:00:00.000Z';
    const file = appendTrace(dir, trace);
    expect(file).toBe(join(dir, '2026-05', '23.jsonl'));
    const lines = readFileSync(file, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]).traceId).toBe('t');
  });

  it('appends a second line to the same day file', () => {
    const a = buildTrace({ traceId: 'a', agent: 'x', model: 'm', input: {}, steps: [], output: {}, durationMs: 0 });
    const b = buildTrace({ traceId: 'b', agent: 'x', model: 'm', input: {}, steps: [], output: {}, durationMs: 0 });
    a.ts = b.ts = '2026-05-23T10:00:00.000Z';
    appendTrace(dir, a); appendTrace(dir, b);
    const lines = readFileSync(join(dir, '2026-05', '23.jsonl'), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
  });
});
