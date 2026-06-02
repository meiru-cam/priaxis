// scripts/__tests__/memory/embed.test.mjs
import { describe, it, expect, vi, afterEach } from 'vitest';
import { embed, getEmbedConfig } from '../../memory/embed.js';

afterEach(() => { vi.restoreAllMocks(); });

describe('getEmbedConfig', () => {
  it('defaults to local Ollama + nomic-embed-text + 768', () => {
    const c = getEmbedConfig();
    expect(c.url).toBe('http://localhost:11434');
    expect(c.model).toBe('nomic-embed-text');
    expect(c.dim).toBe(768);
  });
});

describe('embed', () => {
  it('returns one vector per input text in order', async () => {
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, json: async () => ({ embedding: [n++, 0, 0] }),
    })));
    const out = await embed(['a', 'b']);
    expect(out).toEqual([[0, 0, 0], [1, 0, 0]]);
  });

  it('returns null for a text when Ollama is unreachable (no throw)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ECONNREFUSED'); }));
    const out = await embed(['a']);
    expect(out).toEqual([null]);
  });

  it('returns null on a non-200 response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })));
    expect(await embed(['a'])).toEqual([null]);
  });

  it('returns [] for empty input without calling fetch', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect(await embed([])).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });
});
