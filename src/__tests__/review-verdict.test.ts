import { describe, it, expect } from 'vitest';
import { buildReviewVerdict } from '../lib/review-verdict';
import { buildWeeklyReviewVerdict } from '../lib/review-verdict';
import type { DailyReviewOutput, WeeklyReviewOutput } from '../lib/ai/prompts/common';

const ai: DailyReviewOutput = { successes: [{ content: 'shipped X', category: 'work' }], mood: 'great' };

describe('buildReviewVerdict', () => {
  it('classifies as edit when AI-generated fields (successes/mood) changed', () => {
    const v = buildReviewVerdict({
      traceId: 't1', aiOutput: ai,
      userSuccesses: [{ content: 'shipped Y', category: 'work' }], userMood: 'great',
      fieldsChanged: ['successes'], rating: 5,
    });
    expect(v.outcome).toBe('edit');
    expect(v.traceId).toBe('t1');
    expect(v.userFinal).toEqual({ successes: [{ content: 'shipped Y', category: 'work' }], mood: 'great' });
    expect(v.aiDraft).toBe(ai);
  });

  it('classifies as accept when successes + mood are unchanged (even if other fields were added)', () => {
    const v = buildReviewVerdict({
      traceId: 't1', aiOutput: ai,
      userSuccesses: [{ content: 'shipped X', category: 'work' }], userMood: 'great',
      fieldsChanged: ['gratitude', 'adventures'], rating: 5,
    });
    expect(v.outcome).toBe('accept');
  });

  it('builds a reject verdict with null userFinal', () => {
    const v = buildReviewVerdict({ traceId: 't1', aiOutput: ai, reject: true });
    expect(v.outcome).toBe('reject');
    expect(v.userFinal).toBeNull();
  });

  it('tolerates a missing traceId (null)', () => {
    const v = buildReviewVerdict({ traceId: undefined, aiOutput: ai, reject: true });
    expect(v.traceId).toBeNull();
  });
});

const wai: WeeklyReviewOutput = { challenges: 'too many meetings', nextWeekAdjustments: 'block focus time', mood: 'great', satisfaction: 3 };

describe('buildWeeklyReviewVerdict', () => {
  it('accepts when no AI field changed', () => {
    const v = buildWeeklyReviewVerdict({ traceId: 'tw1', aiOutput: wai, userFinal: { ...wai }, fieldsChanged: [] });
    expect(v).toMatchObject({ traceId: 'tw1', type: 'weekly', outcome: 'accept', rating: null });
    expect(v.aiDraft).toBe(wai);
  });

  it.each(['challenges', 'nextWeekAdjustments', 'mood', 'satisfaction'])('edits when %s changed', (field) => {
    const v = buildWeeklyReviewVerdict({ traceId: 'tw1', aiOutput: wai, userFinal: { ...wai }, fieldsChanged: [field] });
    expect(v.outcome).toBe('edit');
  });

  it('rejects with null userFinal', () => {
    const v = buildWeeklyReviewVerdict({ traceId: 'tw1', aiOutput: wai, reject: true });
    expect(v).toMatchObject({ type: 'weekly', outcome: 'reject', userFinal: null, rating: null });
  });
});
