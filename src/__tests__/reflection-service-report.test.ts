// src/__tests__/reflection-service-report.test.ts
import { describe, it, expect, vi } from 'vitest';

// The LLM call is wrapped — mock it via a service-level seam.
vi.mock('../services/llm-client', () => ({
  callLLM: vi.fn(async () => ({ narrative: 'mocked narrative' })),
}));

import { generateReport } from '../services/reflection-service';

describe('generateReport', () => {
  it('returns a WeekReport with questDeltas[] for period=week', async () => {
    const report = await generateReport('week', '2026-W19');
    expect(report.period).toBe('week');
    if (report.period === 'week') {
      expect(Array.isArray(report.questDeltas)).toBe(true);
      expect(report.narrative).toBe('mocked narrative');
    }
  });

  it('returns a YearReport with valueArc.rows for period=year', async () => {
    const report = await generateReport('year', '2026');
    expect(report.period).toBe('year');
    if (report.period === 'year') {
      expect(Array.isArray(report.valueArc.rows)).toBe(true);
    }
  });

  it('returns a DayReport with tasksDone/habitsChecked for period=day', async () => {
    const report = await generateReport('day', '2026-05-12');
    expect(report.period).toBe('day');
    if (report.period === 'day') {
      expect(typeof report.tasksDone).toBe('number');
      expect(typeof report.habitsChecked).toBe('number');
    }
  });

  it('returns a MonthReport with questsCompleted[] for period=month', async () => {
    const report = await generateReport('month', '2026-05');
    expect(report.period).toBe('month');
    if (report.period === 'month') {
      expect(Array.isArray(report.questsCompleted)).toBe(true);
    }
  });

  it('returns a QuarterReport with seasonsCompleted[] for period=quarter', async () => {
    const report = await generateReport('quarter', '2026-Q2');
    expect(report.period).toBe('quarter');
    if (report.period === 'quarter') {
      expect(Array.isArray(report.seasonsCompleted)).toBe(true);
      expect(report.valueAlignment).toBeDefined();
    }
  });

  it('embeds the dateKey verbatim into report.id', async () => {
    const report = await generateReport('week', '2026-W19');
    expect(report.id).toContain('2026-W19');
    expect(report.dateKey).toBe('2026-W19');
  });

  it('id is deterministic per (period, dateKey)', async () => {
    const a = await generateReport('week', '2026-W19');
    const b = await generateReport('week', '2026-W19');
    expect(a.id).toBe(b.id);
  });
});
