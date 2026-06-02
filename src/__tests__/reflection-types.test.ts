// src/__tests__/reflection-types.test.ts
import { describe, it, expect } from 'vitest';
import type { Review, PeriodReport } from '../types/reflection';
import { REFLECTION_PERIODS, VALUE_TAGS } from '../types/reflection';

describe('reflection types', () => {
  it('exports all 5 period strings in order', () => {
    expect(REFLECTION_PERIODS).toEqual(['day', 'week', 'month', 'quarter', 'year']);
  });
  it('exports the 5 value tags', () => {
    expect(VALUE_TAGS).toEqual(['career', 'curiosity', 'connect', 'finance', 'adventure']);
  });
  it('Review shape compiles', () => {
    const r: Review = {
      id: 'r1', period: 'week', dateKey: '2026-W19',
      createdAt: '2026-05-11', updatedAt: '2026-05-11',
      successes: [{ content: 'x' }], gratitude: [], adventures: [], excitements: [],
    };
    expect(r.period).toBe('week');
  });
  it('discriminated PeriodReport narrows by period', () => {
    const report: PeriodReport = {
      id: 'rep1', period: 'year', dateKey: '2026',
      generatedAt: '2026-05-11', narrative: 'n',
      valueArc: { rows: [] }, throughLine: 'career',
    };
    if (report.period === 'year') expect(report.throughLine).toBe('career');
  });
});
