import { describe, it, expect } from 'vitest';
import {
  describeStats,
  describeProjection,
  describeCounterfactual,
  describeValueLine,
  describe as describeBundle,
} from '../../features/forecast/describe';
import type { HabitStats, Projection, CompoundMetric } from '../../features/forecast/compute';

const baseStats: HabitStats = {
  windowDays: 30,
  effectiveWindowDays: 30,
  completedDays: 12,
  rate: 0.4,
  streak: 2,
  longestStreak: 4,
  firstCompletion: '2026-04-01',
  lastCompletion: '2026-04-24',
  trend: 'flat',
};

const habit = { name: 'Sleep before 23:00' };

describe('describeStats', () => {
  it('produces a header, percent + ratio current line, and confidence caption', () => {
    const out = describeStats(habit, baseStats);
    expect(out.header).toBe('Sleep before 23:00');
    expect(out.currentLine).toBe('12 / 30 days completed (40%)');
    expect(out.trendLine).toBe('Holding steady');
    expect(out.confidenceCaption).toBe('Based on 30 days of data.');
  });

  it('zero-data case shows "No data yet"', () => {
    const out = describeStats(habit, {
      ...baseStats,
      completedDays: 0,
      effectiveWindowDays: 0,
      rate: 0,
      trend: 'insufficient',
    });
    expect(out.currentLine).toBe('No data yet');
    expect(out.trendLine).toBeNull();
    expect(out.confidenceCaption).toMatch(/too thin/i);
  });

  it('thin data shows "too thin" caveat', () => {
    const out = describeStats(habit, {
      ...baseStats,
      effectiveWindowDays: 5,
      completedDays: 2,
      rate: 0.4,
      trend: 'insufficient',
    });
    expect(out.confidenceCaption).toContain('5 days');
    expect(out.confidenceCaption).toContain('too thin');
  });

  it('reports trending up / down', () => {
    const upLine = describeStats(habit, { ...baseStats, trend: 'up' }).trendLine;
    const downLine = describeStats(habit, { ...baseStats, trend: 'down' }).trendLine;
    expect(upLine).toMatch(/up/i);
    expect(downLine).toMatch(/down/i);
  });
});

describe('describeProjection', () => {
  const projection: Projection = {
    horizonDays: 180,
    rateAssumption: 0.4,
    expectedCompletions: 72,
    marginLow: 60,
    marginHigh: 84,
  };
  const compounds: CompoundMetric[] = [
    {
      key: 'morning_hours',
      label: 'Extra morning hours',
      value: 108,
      unit: 'hours',
      assumption: 'each early night ≈ 1.5 hrs',
    },
  ];

  it('headline mentions horizon in months and expected count', () => {
    const lines = describeProjection(projection, compounds, 'early night');
    expect(lines[0]).toContain('72 early nights');
    expect(lines[0]).toContain('6 months');
  });

  it('includes 95% CI line', () => {
    const lines = describeProjection(projection, compounds);
    expect(lines.some((l) => l.includes('95%'))).toBe(true);
    expect(lines.some((l) => l.includes('60–84'))).toBe(true);
  });

  it('appends compound metrics with units', () => {
    const lines = describeProjection(projection, compounds, 'early night');
    expect(lines.some((l) => l.includes('108') && l.includes('hours'))).toBe(true);
  });

  it('handles zero compounds', () => {
    const lines = describeProjection(projection, [], 'completion');
    expect(lines).toHaveLength(2);
  });
});

describe('describeCounterfactual', () => {
  const base: Projection = {
    horizonDays: 180,
    rateAssumption: 0.4,
    expectedCompletions: 72,
    marginLow: 60,
    marginHigh: 84,
  };
  const high: Projection = {
    horizonDays: 180,
    rateAssumption: 0.9,
    expectedCompletions: 162,
    marginLow: 150,
    marginHigh: 174,
  };
  const low: Projection = {
    horizonDays: 180,
    rateAssumption: 0.2,
    expectedCompletions: 36,
    marginLow: 25,
    marginHigh: 47,
  };

  it('renders + delta when better', () => {
    const lines = describeCounterfactual(base, high, [], 'early night');
    expect(lines[0]).toContain('At 90%');
    expect(lines[0]).toContain('162');
    expect(lines[0]).toContain('+90');
  });

  it('renders − delta when worse', () => {
    const lines = describeCounterfactual(base, low, [], 'early night');
    expect(lines[0]).toContain('At 20%');
    expect(lines[0]).toContain('36');
    expect(lines[0]).toContain('−36');
  });
});

describe('describeValueLine', () => {
  it('returns null when no values', () => {
    expect(describeValueLine([])).toBeNull();
  });

  it('single value gets the relation clause', () => {
    const line = describeValueLine([{ label: 'Deep Work', relation: 'mornings sharpen focus' }]);
    expect(line).toContain('Deep Work');
    expect(line).toContain('mornings sharpen focus');
  });

  it('multi values list labels', () => {
    const line = describeValueLine([
      { label: 'Deep Work', relation: '' },
      { label: 'Health', relation: '' },
    ]);
    expect(line).toContain('Deep Work');
    expect(line).toContain('Health');
  });
});

describe('describe (bundle)', () => {
  it('composes a complete shape', () => {
    const bundle = describeBundle({
      habit,
      stats: baseStats,
      baseProjection: {
        horizonDays: 180,
        rateAssumption: 0.4,
        expectedCompletions: 72,
        marginLow: 60,
        marginHigh: 84,
      },
      counterfactuals: [
        {
          horizonDays: 180,
          rateAssumption: 0.9,
          expectedCompletions: 162,
          marginLow: 150,
          marginHigh: 174,
        },
      ],
      compounds: [],
      values: [{ label: 'Deep Work', relation: 'mornings sharpen focus' }],
      noun: 'early night',
    });
    expect(bundle.header).toBe('Sleep before 23:00');
    expect(bundle.currentLine).toContain('40%');
    expect(bundle.projectionLines.length).toBeGreaterThan(0);
    expect(bundle.counterfactualLines.length).toBeGreaterThan(0);
    expect(bundle.valueLine).toContain('Deep Work');
    expect(bundle.confidenceCaption).toContain('30 days');
  });
});
