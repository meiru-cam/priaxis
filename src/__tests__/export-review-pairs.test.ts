import { describe, it, expect } from 'vitest';
import { buildTrainingPairs } from '../../scripts/training/export-review-pairs.ts';

const trace = (traceId: string) => ({
  schemaVersion: 1, traceId, ts: '2026-05-25T00:00:00.000Z', agent: 'review-agent:daily',
  provider: 'deepseek', model: 'deepseek-chat',
  input: { systemPrompt: 'You are a coach.', messages: [{ role: 'user', content: 'Summarize my day: shipped X.' }] },
  steps: [], output: { text: '...' }, verdict: null, durationMs: 1,
});

const aiDraft = { successes: [{ content: 'shipped X', category: 'work' }], mood: 'great' };

describe('buildTrainingPairs', () => {
  it('edit → one DPO pair (chosen=userFinal, rejected=aiDraft) and one SFT example', () => {
    const verdicts = [{ traceId: 'a', type: 'daily', outcome: 'edit' as const, aiDraft, userFinal: { successes: [{ content: 'shipped Y', category: 'work' }], mood: 'great' }, fieldsChanged: ['successes', 'mood'], rating: 5, ts: '2026-05-25T01:00:00Z' }];
    const { dpo, sft, stats } = buildTrainingPairs([trace('a')], verdicts);
    expect(dpo).toHaveLength(1);
    expect(dpo[0].prompt).toContain('Summarize my day');
    expect(dpo[0].chosen).toContain('shipped Y');
    expect(dpo[0].rejected).toContain('shipped X');
    expect(dpo[0].chosen).not.toBe(dpo[0].rejected);
    expect(sft).toHaveLength(1);
    expect(sft[0].response).toContain('shipped Y');
    expect(stats.dpoPairs).toBe(1);
  });

  it('accept → SFT only (response = aiDraft), no DPO', () => {
    const verdicts = [{ traceId: 'a', type: 'daily', outcome: 'accept' as const, aiDraft, userFinal: aiDraft, fieldsChanged: [], rating: 5, ts: '2026-05-25T01:00:00Z' }];
    const { dpo, sft } = buildTrainingPairs([trace('a')], verdicts);
    expect(dpo).toHaveLength(0);
    expect(sft).toHaveLength(1);
    expect(sft[0].response).toContain('shipped X');
  });

  it('reject without replacement → neither, counted in stats', () => {
    const verdicts = [{ traceId: 'a', type: 'daily', outcome: 'reject' as const, aiDraft, userFinal: null, fieldsChanged: [], rating: null, ts: '2026-05-25T01:00:00Z' }];
    const { dpo, sft, stats } = buildTrainingPairs([trace('a')], verdicts);
    expect(dpo).toHaveLength(0);
    expect(sft).toHaveLength(0);
    expect(stats.rejectedNoReplacement).toBe(1);
  });

  it('orphan verdict (no matching trace) is skipped + counted', () => {
    const verdicts = [{ traceId: 'zzz', type: 'daily', outcome: 'edit' as const, aiDraft, userFinal: aiDraft, fieldsChanged: ['mood'], rating: null, ts: '2026-05-25T01:00:00Z' }];
    const { dpo, sft, stats } = buildTrainingPairs([trace('a')], verdicts);
    expect(dpo).toHaveLength(0);
    expect(sft).toHaveLength(0);
    expect(stats.orphanVerdicts).toBe(1);
  });

  it('multiple verdicts for one traceId → latest ts wins', () => {
    const verdicts = [
      { traceId: 'a', type: 'daily', outcome: 'accept' as const, aiDraft, userFinal: aiDraft, fieldsChanged: [], rating: null, ts: '2026-05-25T01:00:00Z' },
      { traceId: 'a', type: 'daily', outcome: 'edit' as const, aiDraft, userFinal: { successes: [{ content: 'shipped Z', category: 'work' }], mood: 'great' }, fieldsChanged: ['successes'], rating: null, ts: '2026-05-25T02:00:00Z' },
    ];
    const { dpo } = buildTrainingPairs([trace('a')], verdicts);
    expect(dpo).toHaveLength(1);
    expect(dpo[0].chosen).toContain('shipped Z');
  });

  it('renders the weekly output shape and weekly system prompt', () => {
    const traces = [{ traceId: 'tw1', input: { systemPrompt: 'weekly sys', messages: [{ role: 'user', content: 'week data' }] } }];
    const verdicts = [{
      traceId: 'tw1', type: 'weekly', outcome: 'accept' as const,
      aiDraft: { challenges: 'too many meetings', nextWeekAdjustments: 'block focus time', mood: 'great', satisfaction: 3 },
      userFinal: null, fieldsChanged: [], rating: null, ts: '2026-05-25T00:00:00Z',
    }] as Parameters<typeof buildTrainingPairs>[1];
    const { sft } = buildTrainingPairs(traces as Parameters<typeof buildTrainingPairs>[0], verdicts);
    expect(sft).toHaveLength(1);
    expect(sft[0].response).toContain('too many meetings');
    expect(sft[0].response).toContain('block focus time');
    expect(sft[0].response).not.toContain('[object Object]');
    expect(sft[0].response).not.toMatch(/^\{/); // not raw JSON
    expect(sft[0].system.toLowerCase()).toContain('weekly');
  });
});
