import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runAgent } from '../../ai/agent-loop.js';

function resp(message, finish_reason = 'stop') {
  return {
    ok: true, status: 200,
    json: async () => ({ choices: [{ message, finish_reason }], usage: { prompt_tokens: 3, completion_tokens: 4 } }),
    text: async () => '',
  };
}

let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'loop-'));
  process.env.DEEPSEEK_API_KEY = 'k';
  process.env.DEEPSEEK_BASE_URL = 'https://api.deepseek.test';
  process.env.DEEPSEEK_MODEL = 'deepseek-chat';
  delete process.env.LANGFUSE_PUBLIC_KEY;
  delete process.env.LANGFUSE_SECRET_KEY;
});
afterEach(() => vi.unstubAllGlobals());

describe('runAgent', () => {
  it('single turn, no tools: returns text and writes one trace line', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => resp({ role: 'assistant', content: 'final answer' })));
    const out = await runAgent({
      agent: 'test:simple', messages: [{ role: 'user', content: 'hi' }], callsDir: dir,
    });
    expect(out.text).toBe('final answer');
    expect(out.steps).toHaveLength(1);
    expect(out.traceId).toBeTruthy();

    const ym = new Date().toISOString().slice(0, 7);
    const day = new Date().toISOString().slice(8, 10);
    const written = readFileSync(join(dir, ym, `${day}.jsonl`), 'utf8').trim().split('\n');
    expect(written).toHaveLength(1);
    const trace = JSON.parse(written[0]);
    expect(trace.traceId).toBe(out.traceId);
    expect(trace.verdict).toBeNull();
    expect(trace.steps).toHaveLength(1);
  });

  it('tool then terminate: dispatches handler, appends tool message, two steps', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(resp({ role: 'assistant', content: null, tool_calls: [
        { id: 'c1', type: 'function', function: { name: 'getCount', arguments: '{"date":"2026-05-23"}' } },
      ] }, 'tool_calls'))
      .mockResolvedValueOnce(resp({ role: 'assistant', content: 'done with 4' }));
    vi.stubGlobal('fetch', fetchMock);

    const seen = [];
    const out = await runAgent({
      agent: 'test:tool',
      messages: [{ role: 'user', content: 'count' }],
      tools: [{ type: 'function', function: { name: 'getCount', parameters: {} } }],
      toolHandlers: { getCount: async (args) => { seen.push(args); return { count: 4 }; } },
      callsDir: dir,
    });

    expect(seen).toEqual([{ date: '2026-05-23' }]);
    expect(out.steps).toHaveLength(2);
    expect(out.text).toBe('done with 4');
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    const toolMsg = secondBody.messages.find(m => m.role === 'tool');
    expect(toolMsg).toBeTruthy();
    expect(JSON.parse(toolMsg.content)).toEqual({ count: 4 });
  });

  it('maxTurns cap: stops looping when provider always asks for tools', async () => {
    const fetchMock = vi.fn(async () => resp({ role: 'assistant', content: 'still going', tool_calls: [
      { id: 'c', type: 'function', function: { name: 'noop', arguments: '{}' } },
    ] }, 'tool_calls'));
    vi.stubGlobal('fetch', fetchMock);
    const out = await runAgent({
      agent: 'test:cap', messages: [{ role: 'user', content: 'go' }],
      tools: [{ type: 'function', function: { name: 'noop' } }],
      toolHandlers: { noop: async () => ({}) }, maxTurns: 3, callsDir: dir,
    });
    expect(out.steps).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('unknown tool: feeds an error payload back, does not throw', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(resp({ role: 'assistant', content: null, tool_calls: [
        { id: 'c1', type: 'function', function: { name: 'ghost', arguments: '{}' } },
      ] }, 'tool_calls'))
      .mockResolvedValueOnce(resp({ role: 'assistant', content: 'recovered' }));
    vi.stubGlobal('fetch', fetchMock);
    const out = await runAgent({
      agent: 'test:ghost', messages: [{ role: 'user', content: 'x' }],
      tools: [{ type: 'function', function: { name: 'ghost' } }], toolHandlers: {}, callsDir: dir,
    });
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    const toolMsg = secondBody.messages.find(m => m.role === 'tool');
    expect(JSON.parse(toolMsg.content).error).toMatch(/ghost/);
    expect(out.text).toBe('recovered');
  });

  it('capture failure does not break the agent (unwritable dir)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => resp({ role: 'assistant', content: 'ok' })));
    const out = await runAgent({
      agent: 'test:badsink', messages: [{ role: 'user', content: 'hi' }],
      callsDir: '/proc/nonexistent/cannot-write',
    });
    expect(out.text).toBe('ok');
  });

  it('null message (e.g. content filter): no crash, run still captured', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => resp(null, 'content_filter')));
    const out = await runAgent({
      agent: 'test:filtered', messages: [{ role: 'user', content: 'hi' }], callsDir: dir,
    });
    expect(out.text).toBe('');
    expect(out.steps).toHaveLength(1);
    const ym = new Date().toISOString().slice(0, 7);
    const day = new Date().toISOString().slice(8, 10);
    const written = readFileSync(join(dir, ym, `${day}.jsonl`), 'utf8').trim().split('\n');
    const trace = JSON.parse(written[written.length - 1]);
    expect(trace.traceId).toBe(out.traceId);
    expect(trace.steps[0].finishReason).toBe('content_filter');
  });

  it('provider error: a partial trace is captured, then the error rethrows', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false, status: 500, json: async () => ({}), text: async () => 'upstream boom',
    })));
    await expect(runAgent({
      agent: 'test:provider-error', messages: [{ role: 'user', content: 'hi' }], callsDir: dir,
    })).rejects.toThrow(/500/);
    const ym = new Date().toISOString().slice(0, 7);
    const day = new Date().toISOString().slice(8, 10);
    const written = readFileSync(join(dir, ym, `${day}.jsonl`), 'utf8').trim().split('\n');
    const trace = JSON.parse(written[written.length - 1]);
    expect(trace.agent).toBe('test:provider-error');
    expect(trace.output.error).toMatch(/500/);
  });
});
