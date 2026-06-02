import { describe, it, expect, vi, afterEach } from 'vitest';
import { callLLM, stripConversationalWrapper } from '../services/llm-client';

afterEach(() => vi.unstubAllGlobals());

describe('callLLM', () => {
  it('posts the prompt to the bridge DeepSeek route and returns text as narrative', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ text: 'a generated narrative' }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const out = await callLLM({ prompt: 'summarize my week', period: 'week' });

    expect(out.narrative).toBe('a generated narrative');
    const [url, opts] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/mcp/ai/deepseek/query');
    const body = JSON.parse(opts.body as string);
    expect(body.messages).toEqual([{ role: 'user', content: 'summarize my week' }]);
    expect(body.agent).toBe('reflection:week');
    expect(typeof body.systemPrompt).toBe('string');
    expect(body.systemPrompt).toMatch(/only the report/i);
  });

  it('strips conversational scaffolding from the returned narrative', async () => {
    const wrapped = "Here's a formatted summary of your week:\n\n## Overview\n- did things\n\nWould you like me to expand on any area?";
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ text: wrapped }) })));
    const out = await callLLM({ prompt: 'p', period: 'week' });
    expect(out.narrative).toBe('## Overview\n- did things');
  });

  it('returns empty narrative on HTTP error without throwing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })));
    const out = await callLLM({ prompt: 'x' });
    expect(out.narrative).toBe('');
  });

  it('returns empty narrative on network error without throwing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down'); }));
    const out = await callLLM({ prompt: 'x' });
    expect(out.narrative).toBe('');
  });

  it("defaults the agent label to reflection:day when period is omitted", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ text: 'n' }) }));
    vi.stubGlobal('fetch', fetchMock);
    await callLLM({ prompt: 'p' });
    const [, opts] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(opts.body as string).agent).toBe('reflection:day');
  });
});

describe('stripConversationalWrapper', () => {
  it('removes a leading "Here\'s a summary…" preamble', () => {
    expect(stripConversationalWrapper("Here's a summary of your week:\n\n## Week\ncontent")).toBe('## Week\ncontent');
  });

  it('removes a trailing offer/question line', () => {
    expect(stripConversationalWrapper('## Week\ncontent\n\nWould you like me to expand on this?')).toBe('## Week\ncontent');
    expect(stripConversationalWrapper('## Week\ncontent\n\nLet me know if you want more detail.')).toBe('## Week\ncontent');
  });

  it('preserves a narrative that starts with a heading or table (no false strip)', () => {
    expect(stripConversationalWrapper('## Overview\n| a | b |\n|---|---|\n| 1 | 2 |')).toBe('## Overview\n| a | b |\n|---|---|\n| 1 | 2 |');
  });

  it('leaves clean narratives untouched', () => {
    expect(stripConversationalWrapper('## Week\n- a\n- b')).toBe('## Week\n- a\n- b');
  });
});
