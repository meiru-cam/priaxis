// scripts/__tests__/memory/build-cases.test.mjs
import { describe, it, expect } from 'vitest';
import { buildVerdictCases, buildWeeklyEpisodes, renderPrompt } from '../../memory/build-cases.js';

describe('renderPrompt', () => {
  it('joins messages; tolerates missing systemPrompt', () => {
    expect(renderPrompt({ messages: [{ role: 'user', content: 'Weekly situation: X' }] })).toBe('Weekly situation: X');
    expect(renderPrompt(undefined)).toBe('');
  });
});

describe('buildVerdictCases', () => {
  const trace = { traceId: 't1', input: { messages: [{ role: 'user', content: 'Weekly situation: did A and B' }] } };
  const verdict = {
    traceId: 't1', type: 'weekly', outcome: 'edit', ts: '2026-05-18T21:00:00Z',
    aiDraft: { challenges: 'c', satisfaction: 3 }, userFinal: { challenges: 'c2', satisfaction: 4 }, fieldsChanged: ['challenges'], rating: null,
  };
  it('builds a weekly verdict-case with draft satisfaction winning over null rating', () => {
    const out = buildVerdictCases([verdict], [trace]);
    expect(out).toHaveLength(1);
    const c = out[0];
    expect(c.id).toBe('verdict:t1');
    expect(c.kind).toBe('verdict');
    expect(c.period).toBe('weekly');
    expect(c.situationText.startsWith('Weekly situation:')).toBe(true);
    expect(c.meta.satisfaction).toBe(4);
    expect(c.meta.outcome).toBe('edit');
    expect(c.embedding).toBeNull();
  });
  it('falls back to aiDraft text for an orphan verdict (no trace)', () => {
    const out = buildVerdictCases([{ ...verdict, traceId: null }], []);
    expect(out).toHaveLength(1);
    expect(out[0].id.startsWith('verdict:')).toBe(true);
    expect(out[0].situationText.length).toBeGreaterThan(0);
  });
  it('dedupes by id (latest ts wins)', () => {
    const older = { ...verdict, ts: '2026-05-18T20:00:00Z', userFinal: { satisfaction: 2 } };
    const out = buildVerdictCases([older, verdict], [trace]);
    expect(out).toHaveLength(1);
    expect(out[0].meta.satisfaction).toBe(4);
  });
});

describe('buildWeeklyEpisodes', () => {
  const ev = (type, extra) => ({ ts: extra.ts, type, ...extra });
  const events = [
    ev('task.completed', { ts: '2026-05-19T10:00:00Z', entity: { name: 'Task A' } }),
    ev('task.completed', { ts: '2026-05-20T10:00:00Z', entity: { name: 'Task B' } }),
    ev('quest.progress_updated', { ts: '2026-05-19T09:00:00Z', entity: { id: 'q1', name: 'Quest Q' }, payload: { autoProgress: 20 } }),
    ev('quest.progress_updated', { ts: '2026-05-21T09:00:00Z', entity: { id: 'q1', name: 'Quest Q' }, payload: { autoProgress: 60 } }),
  ];
  it('aggregates one episode per ISO week with task names and a quest delta', () => {
    const out = buildWeeklyEpisodes(events);
    expect(out).toHaveLength(1);
    const c = out[0];
    expect(c.id).toBe('episode:2026-05-18');
    expect(c.period).toBe('weekly');
    expect(c.situationText).toContain('Task A');
    expect(c.situationText).toContain('Task B');
    expect(c.meta.questDelta).toBe(40);
    expect(c.outcomeText).toContain('+40%');
    expect(c.decisionText).toBeUndefined();
    expect(c.embedding).toBeNull();
  });
  it('splits events across two weeks into two episodes', () => {
    const more = [...events, ev('task.completed', { ts: '2026-05-26T10:00:00Z', entity: { name: 'Task C' } })];
    const ids = buildWeeklyEpisodes(more).map((c) => c.id).sort();
    expect(ids).toEqual(['episode:2026-05-18', 'episode:2026-05-25']);
  });
});
