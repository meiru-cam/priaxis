import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { deepseekChat } from '../../ai/deepseek-provider.js';

function mockFetchOnce(status, jsonBody) {
  return vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => jsonBody,
    text: async () => JSON.stringify(jsonBody),
  }));
}

describe('deepseekChat', () => {
  beforeEach(() => {
    process.env.DEEPSEEK_API_KEY = 'test-key';
    process.env.DEEPSEEK_BASE_URL = 'https://api.deepseek.test';
    process.env.DEEPSEEK_MODEL = 'deepseek-chat';
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('posts to /chat/completions with auth + parses message and usage', async () => {
    const fetchMock = mockFetchOnce(200, {
      choices: [{ message: { content: 'hi', role: 'assistant' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 11, completion_tokens: 7 },
    });
    vi.stubGlobal('fetch', fetchMock);

    const out = await deepseekChat([{ role: 'user', content: 'hello' }]);

    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.deepseek.test/chat/completions');
    expect(opts.headers.Authorization).toBe('Bearer test-key');
    expect(JSON.parse(opts.body).model).toBe('deepseek-chat');
    expect(out.responseMessage.content).toBe('hi');
    expect(out.finishReason).toBe('stop');
    expect(out.usage).toEqual({ promptTokens: 11, completionTokens: 7 });
    expect(typeof out.latencyMs).toBe('number');
  });

  it('includes tools + tool_choice only when tools provided', async () => {
    const fetchMock = mockFetchOnce(200, { choices: [{ message: { content: 'x' }, finish_reason: 'stop' }] });
    vi.stubGlobal('fetch', fetchMock);
    await deepseekChat([{ role: 'user', content: 'q' }], [{ type: 'function', function: { name: 't' } }]);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.tools).toHaveLength(1);
    expect(body.tool_choice).toBe('auto');
  });

  it('throws when key missing', async () => {
    delete process.env.DEEPSEEK_API_KEY;
    await expect(deepseekChat([{ role: 'user', content: 'q' }])).rejects.toThrow(/DEEPSEEK_API_KEY/);
  });

  it('throws on non-2xx with status + body', async () => {
    vi.stubGlobal('fetch', mockFetchOnce(429, { error: 'rate limited' }));
    await expect(deepseekChat([{ role: 'user', content: 'q' }])).rejects.toThrow(/429/);
  });
});
