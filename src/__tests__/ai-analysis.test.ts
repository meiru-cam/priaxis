/**
 * Tests for ai-analysis.analyzeTaskCompletion
 *
 * After the centralized-prompt refactor, analyzeTaskCompletion must route through
 * /ai/claude/query (via proxyClaudeQuery) with prompt-based JSON output, and
 * fall back to a local analysis on any failure.
 * generateLocalAnalysis is now private; fallback behavior is tested via the
 * public API by making Claude requests fail.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.doMock('../lib/bridge', () => ({
  BRIDGE_URL: 'http://127.0.0.1:3002',
  BRIDGE_TOKEN: 'test-token',
  bridgeHeaders: vi.fn(() => ({ 'Content-Type': 'application/json' })),
}));

const { analyzeTaskCompletion, isAIAvailable } = await import(
  '../services/ai-analysis'
);

function makeFetch(json: unknown) {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => json,
    text: async () => JSON.stringify(json),
  });
}

function makeFetchFail(status = 500) {
  return vi.fn().mockResolvedValue({
    ok: false,
    status,
    statusText: 'Internal Server Error',
    json: async () => ({ error: 'fail' }),
    text: async () => 'fail',
  });
}

const validAnalysisJson = JSON.stringify({
  summary: 'Solid work on this task.',
  affirmation: 'You are making steady progress.',
  attributeGains: [{ attribute: 'Action', reason: 'Shipped the task' }],
  skillProgress: [{ skill: 'Time management', reason: 'Stayed on schedule' }],
  insights: ['Felt focused'],
  growthSuggestions: ['Keep scheduling short focus blocks'],
});

describe('ai-analysis', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('analyzeTaskCompletion', () => {
    it('calls /ai/claude/query (not OpenAI or Gemini)', async () => {
      const fetchMock = makeFetch({ text: validAnalysisJson });
      global.fetch = fetchMock;

      await analyzeTaskCompletion({
        taskName: 'Review notes',
        review: 'Took 45 minutes, felt productive',
        language: 'en',
      });

      expect(fetchMock).toHaveBeenCalledOnce();
      const [url] = fetchMock.mock.calls[0] as [string, ...unknown[]];
      expect(url).toContain('/ai/claude/query');
      expect(url).not.toContain('/ai/openai');
      expect(url).not.toContain('/ai/gemini');
    });

    it('parses a valid JSON response into a structured analysis', async () => {
      global.fetch = makeFetch({ text: validAnalysisJson });

      const result = await analyzeTaskCompletion({
        taskName: 'Review notes',
        review: 'Focused session',
        language: 'en',
      });

      expect(result.success).toBe(true);
      expect(result.analysis?.summary).toBe('Solid work on this task.');
      expect(result.analysis?.affirmation).toBe('You are making steady progress.');
    });

    it('tolerates ```json ...``` fenced output from the model', async () => {
      const fenced = '```json\n' + validAnalysisJson + '\n```';
      global.fetch = makeFetch({ text: fenced });

      const result = await analyzeTaskCompletion({
        taskName: 'Task',
        review: 'Review text',
        language: 'en',
      });

      expect(result.success).toBe(true);
      expect(result.analysis?.summary).toBe('Solid work on this task.');
    });

    it('falls back to generateLocalAnalysis when Claude request fails', async () => {
      global.fetch = makeFetchFail(503);

      const result = await analyzeTaskCompletion({
        taskName: 'Write report',
        review: 'Hard but done',
        satisfaction: 4,
        language: 'en',
      });

      // Local fallback still returns success with a summary
      expect(result.success).toBe(true);
      expect(result.analysis?.summary).toBeTruthy();
    });

    it('falls back to local analysis when Claude returns unparseable text', async () => {
      global.fetch = makeFetch({ text: 'no json at all here just prose' });

      const result = await analyzeTaskCompletion({
        taskName: 'Task',
        review: 'Nothing structured',
        language: 'en',
      });

      expect(result.success).toBe(true);
      expect(result.analysis?.summary).toBeTruthy();
    });
  });

  describe('local fallback (via analyzeTaskCompletion)', () => {
    it('produces a valid fallback when network is unavailable', async () => {
      // generateLocalAnalysis is now private; test the fallback via the public API
      global.fetch = makeFetchFail(503);
      const result = await analyzeTaskCompletion({
        taskName: 'Ship docs',
        review: 'Felt great, finished early',
        satisfaction: 5,
        language: 'en',
      });
      expect(result.success).toBe(true);
      expect(result.analysis?.summary).toBeTruthy();
      expect(result.analysis?.affirmation).toBeTruthy();
    });
  });

  describe('isAIAvailable', () => {
    it('returns true (Claude has no separate API key)', () => {
      expect(isAIAvailable()).toBe(true);
    });
  });
});
