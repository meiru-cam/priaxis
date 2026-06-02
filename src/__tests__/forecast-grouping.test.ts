import { describe, it, expect } from 'vitest';
import { groupForecastsByGoal, groupForecastsByType } from '../features/forecast/forecast-grouping';
import type { Forecast } from '../types/forecast';
import type { KGNode } from '../lib/kg/types';

const baseForecast = (over: Partial<Forecast>): Forecast => ({
  id: 'f1',
  question: 'q?',
  type: 'quest',
  linkedEntities: [],
  horizon: { until: '2026-12-31', days: 30 },
  probability: 0.5,
  ci90: [0.4, 0.6],
  rationale: '',
  evidence: [],
  swing: 0,
  generatedAt: '2026-05-28T00:00:00Z',
  ...over,
});

const baseGoal = (id: string, label: string, linkedEntities: string[]): KGNode => ({
  id,
  type: 'goal',
  label,
  description: '',
  confidence: 0.9,
  status: 'confirmed',
  source: 'user',
  linkedEntities,
  tags: [],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
});

describe('groupForecastsByGoal', () => {
  it('groups a forecast under the goal that links its entity', () => {
    const goals: KGNode[] = [baseGoal('g1', 'Thesis', ['quest-1'])];
    const forecasts: Forecast[] = [
      baseForecast({ id: 'f1', linkedEntities: [{ kind: 'quest', id: 'quest-1', name: 'Ch4' }] }),
    ];
    const groups = groupForecastsByGoal(forecasts, goals);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: 'g1', label: 'Thesis' });
    expect(groups[0].open).toHaveLength(1);
    expect(groups[0].open[0].id).toBe('f1');
  });

  it('puts a forecast with no matching goal in the unassigned group', () => {
    const goals: KGNode[] = [baseGoal('g1', 'Thesis', ['quest-1'])];
    const forecasts: Forecast[] = [
      baseForecast({ id: 'f-orphan', linkedEntities: [{ kind: 'quest', id: 'quest-x', name: '?' }] }),
    ];
    const groups = groupForecastsByGoal(forecasts, goals);
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe('unassigned');
    expect(groups[0].open[0].id).toBe('f-orphan');
  });

  it('lists a forecast under each goal it links to (duplicates allowed)', () => {
    const goals: KGNode[] = [
      baseGoal('g1', 'Thesis', ['quest-1']),
      baseGoal('g2', 'Research', ['quest-1']),
    ];
    const forecasts: Forecast[] = [
      baseForecast({ id: 'f1', linkedEntities: [{ kind: 'quest', id: 'quest-1', name: 'Ch4' }] }),
    ];
    const groups = groupForecastsByGoal(forecasts, goals);
    expect(groups.map((g) => g.key).sort()).toEqual(['g1', 'g2']);
    expect(groups.find((g) => g.key === 'g1')!.open[0].id).toBe('f1');
    expect(groups.find((g) => g.key === 'g2')!.open[0].id).toBe('f1');
  });

  it('separates open and resolved forecasts within each group', () => {
    const goals: KGNode[] = [baseGoal('g1', 'Thesis', ['quest-1'])];
    const forecasts: Forecast[] = [
      baseForecast({ id: 'open-1', linkedEntities: [{ kind: 'quest', id: 'quest-1', name: '' }] }),
      baseForecast({
        id: 'resolved-1',
        linkedEntities: [{ kind: 'quest', id: 'quest-1', name: '' }],
        resolvedAt: '2026-05-01T00:00:00Z',
        actualOutcome: true,
      }),
    ];
    const groups = groupForecastsByGoal(forecasts, goals);
    expect(groups[0].open).toHaveLength(1);
    expect(groups[0].open[0].id).toBe('open-1');
    expect(groups[0].resolved).toHaveLength(1);
    expect(groups[0].resolved[0].id).toBe('resolved-1');
  });

  it('ignores non-confirmed and non-goal KG nodes', () => {
    const nodes: KGNode[] = [
      baseGoal('g1', 'Confirmed goal', ['quest-1']),
      { ...baseGoal('g2', 'Proposed goal', ['quest-1']), status: 'proposed' },
      { ...baseGoal('p1', 'Pattern', ['quest-1']), type: 'pattern' },
    ];
    const forecasts: Forecast[] = [
      baseForecast({ id: 'f1', linkedEntities: [{ kind: 'quest', id: 'quest-1', name: '' }] }),
    ];
    const groups = groupForecastsByGoal(forecasts, nodes);
    expect(groups.map((g) => g.key)).toEqual(['g1']);
  });

  it('returns empty array for empty forecast input', () => {
    expect(groupForecastsByGoal([], [baseGoal('g1', 'Thesis', [])])).toEqual([]);
  });

  it('omits empty goal groups', () => {
    const goals: KGNode[] = [
      baseGoal('g1', 'Thesis', ['quest-1']),
      baseGoal('g2', 'Empty', ['quest-x']),
    ];
    const forecasts: Forecast[] = [
      baseForecast({ id: 'f1', linkedEntities: [{ kind: 'quest', id: 'quest-1', name: '' }] }),
    ];
    const groups = groupForecastsByGoal(forecasts, goals);
    expect(groups.map((g) => g.key)).toEqual(['g1']);
  });
});

describe('groupForecastsByType', () => {
  it('groups by forecast.type', () => {
    const forecasts: Forecast[] = [
      baseForecast({ id: 'a', type: 'quest' }),
      baseForecast({ id: 'b', type: 'habit' }),
      baseForecast({ id: 'c', type: 'quest' }),
    ];
    const groups = groupForecastsByType(forecasts);
    expect(groups.map((g) => g.key).sort()).toEqual(['habit', 'quest']);
    expect(groups.find((g) => g.key === 'quest')!.open).toHaveLength(2);
  });

  it('separates resolved from open within a type group', () => {
    const forecasts: Forecast[] = [
      baseForecast({ id: 'a', type: 'quest' }),
      baseForecast({ id: 'b', type: 'quest', resolvedAt: '2026-05-01T00:00:00Z', actualOutcome: false }),
    ];
    const groups = groupForecastsByType(forecasts);
    expect(groups[0].open).toHaveLength(1);
    expect(groups[0].resolved).toHaveLength(1);
  });

  it('returns empty array for empty input', () => {
    expect(groupForecastsByType([])).toEqual([]);
  });
});
