// scripts/__tests__/memory/build-cli.test.mjs
import { describe, it, expect, beforeEach } from 'vitest';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runBuild } from '../../memory/build-cases.js';
import { readCasesFile, readMeta } from '../../memory/index-store.js';

let root;
beforeEach(() => {
  root = join(tmpdir(), `build-${Date.now()}-${Math.random()}`);
  rmSync(root, { recursive: true, force: true });
  mkdirSync(join(root, 'runs', 'verdicts', '2026-05'), { recursive: true });
  mkdirSync(join(root, 'runs', 'llm-calls', '2026-05'), { recursive: true });
  mkdirSync(join(root, 'runs', 'events'), { recursive: true });
  writeFileSync(join(root, 'runs', 'verdicts', '2026-05', '18.jsonl'),
    JSON.stringify({ traceId: 't1', type: 'weekly', outcome: 'accept', aiDraft: { challenges: 'c' }, userFinal: null, fieldsChanged: [], rating: null, ts: '2026-05-18T21:00:00Z' }) + '\n');
  writeFileSync(join(root, 'runs', 'llm-calls', '2026-05', '18.jsonl'),
    JSON.stringify({ traceId: 't1', input: { messages: [{ role: 'user', content: 'Weekly situation' }] } }) + '\n');
  writeFileSync(join(root, 'runs', 'events', '2026-05-19.jsonl'),
    JSON.stringify({ ts: '2026-05-19T10:00:00Z', type: 'task.completed', entity: { name: 'Task A' } }) + '\n');
});

const fakeEmbed = async (texts) => texts.map(() => [1, 0, 0]);

describe('runBuild', () => {
  it('builds index with embeddings and writes _meta', async () => {
    const stats = await runBuild({ root, embedFn: fakeEmbed, embedModel: 'nomic-embed-text', dim: 3 });
    const cases = readCasesFile(join(root, 'runs', 'cases', 'index.jsonl'));
    expect(cases.map((c) => c.id).sort()).toEqual(['episode:2026-05-18', 'verdict:t1']);
    expect(cases.every((c) => Array.isArray(c.embedding) && c.embedModel === 'nomic-embed-text')).toBe(true);
    expect(readMeta(join(root, 'runs', 'cases'))).toMatchObject({ model: 'nomic-embed-text', dim: 3, count: 2 });
    expect(stats.embedded).toBe(2);
  });
  it('is incremental: a second run with the same model re-embeds nothing', async () => {
    await runBuild({ root, embedFn: fakeEmbed, embedModel: 'nomic-embed-text', dim: 3 });
    const stats2 = await runBuild({ root, embedFn: fakeEmbed, embedModel: 'nomic-embed-text', dim: 3 });
    expect(stats2.embedded).toBe(0);
    expect(stats2.reused).toBe(2);
  });
  it('re-embeds all when the embed model changes', async () => {
    await runBuild({ root, embedFn: fakeEmbed, embedModel: 'nomic-embed-text', dim: 3 });
    const stats2 = await runBuild({ root, embedFn: fakeEmbed, embedModel: 'other-model', dim: 3 });
    expect(stats2.embedded).toBe(2);
  });
  it('stores embedding:null when embedFn returns null (Ollama down)', async () => {
    const stats = await runBuild({ root, embedFn: async (t) => t.map(() => null), embedModel: 'nomic-embed-text', dim: 3 });
    const cases = readCasesFile(join(root, 'runs', 'cases', 'index.jsonl'));
    expect(cases.every((c) => c.embedding === null)).toBe(true);
    expect(stats.embedFailures).toBe(2);
  });
});
