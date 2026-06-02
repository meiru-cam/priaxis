// scripts/__tests__/kg/synthesize.test.mjs
import { describe, it, expect } from 'vitest';
import { mapProposalsToNodes, synthesizePatterns, extractJsonArray } from '../../kg/synthesize.js';

const existing = [
  { type: 'pattern', label: 'Drops habits in deadline weeks', status: 'confirmed' },
  { type: 'pattern', label: 'Procrastinates on admin', status: 'rejected' },
];

describe('mapProposalsToNodes', () => {
  it('keeps novel proposals, drops dupes of confirmed/rejected, drops malformed', () => {
    const raw = [
      { title: 'Batches deep work in the morning', description: 'x', confidence: 0.7, evidence: '5/8 weeks' },
      { title: 'drops HABITS in deadline weeks', description: 'y', confidence: 0.9, evidence: 'z' }, // dup confirmed (case-insensitive)
      { title: 'Procrastinates on admin', description: 'y', confidence: 0.5, evidence: 'z' },        // dup rejected
      { description: 'no title' },                                                                    // malformed
    ];
    const nodes = mapProposalsToNodes(raw, existing);
    expect(nodes).toHaveLength(1);
    expect(nodes[0]).toMatchObject({ type: 'pattern', status: 'proposed', source: 'inferred', label: 'Batches deep work in the morning', confidence: 0.7 });
    expect(nodes[0].id).toBeTruthy();
  });

  it('returns [] for empty raw array', () => {
    const nodes = mapProposalsToNodes([], existing);
    expect(nodes).toEqual([]);
  });

  it('clamps out-of-range confidence and defaults non-number confidence', () => {
    const raw = [
      { title: 'High confidence proposal', description: 'a', confidence: 1.5, evidence: 'lots' },
      { title: 'Non-number confidence proposal', description: 'b', confidence: 'high', evidence: 'some' },
    ];
    const nodes = mapProposalsToNodes(raw, []);
    expect(nodes).toHaveLength(2);
    expect(nodes[0].confidence).toBe(1.0);
    expect(nodes[1].confidence).toBe(0.5);
  });

  it('does not drop dupes of proposed-status patterns', () => {
    const existingProposed = [{ type: 'pattern', label: 'Batches deep work in the morning', status: 'proposed' }];
    const raw = [{ title: 'Batches deep work in the morning', description: 'x', confidence: 0.7, evidence: '' }];
    const nodes = mapProposalsToNodes(raw, existingProposed);
    expect(nodes).toHaveLength(1); // proposed-status does NOT block re-proposal
  });
});

describe('synthesizePatterns', () => {
  it('runs the agent, maps + dedups, caps to k', async () => {
    const runAgentFn = async () => ({ text: JSON.stringify([
      { title: 'Batches deep work in the morning', description: 'x', confidence: 0.7, evidence: '5/8 weeks' },
    ]), traceId: 't1' });
    const out = await synthesizePatterns({ root: '/tmp/none', gameState: {}, existingPatterns: existing, runAgentFn });
    expect(out.degraded).toBe(false);
    expect(out.proposed).toHaveLength(1);
    expect(out.proposed[0].label).toBe('Batches deep work in the morning');
  });

  it('degrades (no throw) when the agent throws', async () => {
    const runAgentFn = async () => { throw new Error('deepseek down'); };
    const out = await synthesizePatterns({ root: '/tmp/none', gameState: {}, existingPatterns: existing, runAgentFn });
    expect(out).toEqual({ proposed: [], degraded: true });
  });

  it('degrades when the agent returns non-JSON', async () => {
    const runAgentFn = async () => ({ text: 'sorry, here are some thoughts...' });
    const out = await synthesizePatterns({ root: '/tmp/none', gameState: {}, existingPatterns: existing, runAgentFn });
    expect(out).toEqual({ proposed: [], degraded: true });
  });

  it('forwards traceId from the agent', async () => {
    const runAgentFn = async () => ({ text: JSON.stringify([
      { title: 'Novel pattern', description: 'd', confidence: 0.6, evidence: '' },
    ]), traceId: 'trace-abc' });
    const out = await synthesizePatterns({ root: '/tmp/none', gameState: {}, existingPatterns: [], runAgentFn });
    expect(out.traceId).toBe('trace-abc');
    expect(out.degraded).toBe(false);
  });

  it('passes the quest-snapshot guardrail to the agent prompt', async () => {
    let captured = null;
    const runAgentFn = async (args) => { captured = args; return { text: '[]' }; };
    await synthesizePatterns({ root: '/tmp/none', gameState: {}, existingPatterns: [], runAgentFn });
    expect(captured.systemPrompt).toMatch(/QUEST PROGRESS is a current SNAPSHOT/);
    expect(captured.systemPrompt).toMatch(/week-by-week/);
  });

  it('parses output wrapped in leading prose + a json fence (real DeepSeek shape)', async () => {
    const runAgentFn = async () => ({ text:
      'Here is the analysis, grounded in the event counts:\n\n```json\n' +
      JSON.stringify([{ title: 'Boom-bust productivity cycle', description: 'x', confidence: 0.9, evidence: '16→1 in a week' }]) +
      '\n```' });
    const out = await synthesizePatterns({ root: '/tmp/none', gameState: {}, existingPatterns: [], runAgentFn });
    expect(out.degraded).toBe(false);
    expect(out.proposed).toHaveLength(1);
    expect(out.proposed[0].label).toBe('Boom-bust productivity cycle');
  });
});

describe('extractJsonArray', () => {
  it('extracts from a bare ``` fence with no json tag', () => {
    expect(JSON.parse(extractJsonArray('```\n[{"a":1}]\n```'))).toEqual([{ a: 1 }]);
  });
  it('extracts from leading prose with no fence', () => {
    expect(JSON.parse(extractJsonArray('Sure! [{"a":1}] hope that helps'))).toEqual([{ a: 1 }]);
  });
  it('extracts a plain array unchanged', () => {
    expect(JSON.parse(extractJsonArray('[{"a":1}]'))).toEqual([{ a: 1 }]);
  });
});
