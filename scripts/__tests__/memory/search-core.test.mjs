// scripts/__tests__/memory/search-core.test.mjs
import { describe, it, expect } from 'vitest';
import { cosineSim, applyFilters, rankCases } from '../../memory/search-core.js';

const C = (id, period, vec, date, extra = {}) => ({
  id, kind: period === 'weekly' ? 'episode' : 'verdict', period, date,
  situationText: id, meta: {}, embedding: vec, embedModel: 'm', ts: date, ...extra,
});

describe('cosineSim', () => {
  it('is 1 for identical direction, 0 for orthogonal', () => {
    expect(cosineSim([1, 0], [2, 0])).toBeCloseTo(1);
    expect(cosineSim([1, 0], [0, 1])).toBeCloseTo(0);
  });
  it('returns 0 when either vector is null/empty', () => {
    expect(cosineSim(null, [1, 0])).toBe(0);
    expect(cosineSim([1, 0], [])).toBe(0);
  });
});

describe('applyFilters', () => {
  const cases = [C('a', 'weekly', [1, 0], '2026-05-18'), C('b', 'daily', [1, 0], '2026-05-19')];
  it('filters by period', () => {
    expect(applyFilters(cases, { period: 'weekly' }).map(c => c.id)).toEqual(['a']);
  });
  it('filters by dateFrom/dateTo inclusive', () => {
    expect(applyFilters(cases, { dateFrom: '2026-05-19' }).map(c => c.id)).toEqual(['b']);
  });
  it('no filters returns all', () => {
    expect(applyFilters(cases, {}).length).toBe(2);
  });
});

describe('rankCases', () => {
  const cases = [
    C('near', 'weekly', [1, 0, 0], '2026-05-01'),
    C('mid', 'weekly', [0.7, 0.7, 0], '2026-05-02'),
    C('far', 'weekly', [0, 1, 0], '2026-05-03'),
    C('daily', 'daily', [1, 0, 0], '2026-05-04'),
  ];
  it('returns top-k by cosine, closest first, filtered', () => {
    const { results, degraded } = rankCases({ queryEmbedding: [1, 0, 0], cases, filters: { period: 'weekly' }, k: 2 });
    expect(degraded).toBe(false);
    expect(results.map(r => r.id)).toEqual(['near', 'mid']);
    expect(results[0].score).toBeGreaterThan(results[1].score);
  });
  it('degrades to recency sort (newest date first) when queryEmbedding is null', () => {
    const { results, degraded } = rankCases({ queryEmbedding: null, cases, filters: { period: 'weekly' }, k: 2 });
    expect(degraded).toBe(true);
    expect(results.map(r => r.id)).toEqual(['far', 'mid']);
  });
  it('degrades when a survivor has a null embedding', () => {
    const withNull = [...cases, C('noemb', 'weekly', null, '2026-05-09')];
    const { degraded } = rankCases({ queryEmbedding: [1, 0, 0], cases: withNull, filters: { period: 'weekly' }, k: 2 });
    expect(degraded).toBe(true);
  });
});
