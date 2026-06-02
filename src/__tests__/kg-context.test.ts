import { describe, it, expect } from 'vitest';
import {
  kgSearch,
  kgGetValues,
  kgGetPatterns,
  kgGetGoals,
  kgGetRelated,
  kgGetTimeline,
  kgGetEdges,
} from '../lib/kg/tools';
import type { KGNode, KGEdge, KGState } from '../lib/kg/types';
import { buildAlwaysContext, buildScoredContext } from '../lib/kg/context-manager';
import { DEFAULT_CONTEXT_CONFIG } from '../lib/kg/types';

const DAY = 24 * 60 * 60 * 1000;
const WEEK_AGO = new Date(Date.now() - 7 * DAY).toISOString();
const MONTH_AGO = new Date(Date.now() - 28 * DAY).toISOString();
const TWO_MONTHS_AGO = new Date(Date.now() - 60 * DAY).toISOString();

function n(overrides: Partial<KGNode>): KGNode {
  return {
    id: 'node-default',
    type: 'value',
    label: 'Default',
    description: 'A default node',
    confidence: 0.8,
    status: 'confirmed',
    source: 'inferred',
    linkedEntities: [],
    tags: [],
    createdAt: WEEK_AGO,
    updatedAt: WEEK_AGO,
    ...overrides,
  };
}

function e(overrides: Partial<KGEdge>): KGEdge {
  return {
    id: 'edge-default',
    source: 'a',
    target: 'b',
    type: 'supports',
    weight: 0.7,
    evidence: 'default',
    ...overrides,
  };
}

const fixtureState: KGState = {
  nodes: [
    n({ id: 'v1', type: 'value', label: 'Deep Work', tags: ['productivity'], confidence: 0.9, status: 'confirmed', updatedAt: WEEK_AGO }),
    n({ id: 'v2', type: 'value', label: 'Health', tags: ['health'], confidence: 0.6, status: 'confirmed', updatedAt: MONTH_AGO }),
    n({ id: 'b1', type: 'belief', label: 'Morning person', tags: ['productivity'], status: 'confirmed', updatedAt: WEEK_AGO }),
    n({ id: 'p1', type: 'pattern', label: '3 tasks per day', tags: ['productivity'], status: 'confirmed', createdAt: WEEK_AGO, updatedAt: WEEK_AGO }),
    n({ id: 'p2', type: 'pattern', label: 'Weekend slump', tags: ['health'], status: 'confirmed', createdAt: TWO_MONTHS_AGO, updatedAt: TWO_MONTHS_AGO }),
    n({ id: 'g1', type: 'goal', label: 'Become researcher', status: 'confirmed', linkedEntities: ['quest-123'] }),
    n({ id: 'g2', type: 'goal', label: 'Build Priaxis', status: 'proposed', linkedEntities: ['quest-456'] }),
    n({ id: 'r1', type: 'skill', label: 'Meditation', status: 'rejected', tags: ['health'] }),
  ],
  edges: [
    e({ id: 'e1', source: 'v1', target: 'b1', type: 'supports' }),
    e({ id: 'e2', source: 'v1', target: 'v2', type: 'contradicts' }),
    e({ id: 'e3', source: 'g1', target: 'v1', type: 'requires' }),
    e({ id: 'e4', source: 'p1', target: 'v1', type: 'derived-from' }),
  ],
  lastSynthesis: null,
  synthesisCadence: 'weekly',
};

describe('kgSearch', () => {
  it('matches nodes by label substring (case-insensitive)', () => {
    const results = kgSearch(fixtureState, { query: 'deep' });
    expect(results.some((n) => n.id === 'v1')).toBe(true);
  });

  it('matches nodes by tag', () => {
    const results = kgSearch(fixtureState, { query: 'health' });
    expect(results.some((n) => n.id === 'v2')).toBe(true);
  });

  it('excludes rejected nodes', () => {
    const results = kgSearch(fixtureState, { query: 'meditation' });
    expect(results).toHaveLength(0);
  });

  it('respects maxResults', () => {
    const results = kgSearch(fixtureState, { query: 'p', maxResults: 1 });
    expect(results.length).toBeLessThanOrEqual(1);
  });

  it('returns empty array when no matches', () => {
    const results = kgSearch(fixtureState, { query: 'nonexistent' });
    expect(results).toHaveLength(0);
  });
});

describe('kgGetValues', () => {
  it('returns only confirmed values', () => {
    const results = kgGetValues(fixtureState, {});
    expect(results.every((n) => n.type === 'value' && n.status === 'confirmed')).toBe(true);
  });

  it('filters by minConfidence', () => {
    const results = kgGetValues(fixtureState, { minConfidence: 0.7 });
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('v1');
  });
});

describe('kgGetPatterns', () => {
  it('returns confirmed patterns', () => {
    const results = kgGetPatterns(fixtureState, {});
    expect(results.every((n) => n.type === 'pattern')).toBe(true);
  });

  it('filters by recency (days)', () => {
    const results = kgGetPatterns(fixtureState, { days: 30 });
    expect(results.some((n) => n.id === 'p1')).toBe(true);
    expect(results.some((n) => n.id === 'p2')).toBe(false);
  });

  it('filters by category (tag match)', () => {
    const results = kgGetPatterns(fixtureState, { category: 'health' });
    expect(results.every((n) => n.tags.includes('health'))).toBe(true);
  });
});

describe('kgGetGoals', () => {
  it('returns goals matching status filter', () => {
    const confirmed = kgGetGoals(fixtureState, { status: 'confirmed' });
    expect(confirmed).toHaveLength(1);
    expect(confirmed[0].id).toBe('g1');
  });

  it('returns all non-rejected goals when no status filter', () => {
    const all = kgGetGoals(fixtureState, {});
    expect(all).toHaveLength(2);
  });
});

describe('kgGetRelated', () => {
  it('returns nodes connected by edges (depth 1)', () => {
    const results = kgGetRelated(fixtureState, { entityId: 'v1', depth: 1 });
    const ids = results.map((n) => n.id);
    expect(ids).toContain('b1');
    expect(ids).toContain('v2');
  });

  it('returns nodes linked via linkedEntities', () => {
    const results = kgGetRelated(fixtureState, { entityId: 'quest-123' });
    expect(results.some((n) => n.id === 'g1')).toBe(true);
  });

  it('respects maxResults', () => {
    const results = kgGetRelated(fixtureState, { entityId: 'v1', maxResults: 1 });
    expect(results.length).toBeLessThanOrEqual(1);
  });
});

describe('kgGetTimeline', () => {
  it('returns nodes updated within the date range', () => {
    const from = new Date(Date.now() - 14 * DAY).toISOString();
    const to = new Date(Date.now() - 1 * DAY).toISOString();
    const results = kgGetTimeline(fixtureState, { from, to });
    const ids = results.map((n) => n.id);
    expect(ids).toContain('v1');
    expect(ids).not.toContain('p2');
  });
});

describe('kgGetEdges', () => {
  it('returns edges connected to a node', () => {
    const results = kgGetEdges(fixtureState, { nodeId: 'v1' });
    expect(results.length).toBeGreaterThanOrEqual(3);
  });

  it('filters by edge type', () => {
    const results = kgGetEdges(fixtureState, { nodeId: 'v1', type: 'contradicts' });
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('e2');
  });

  it('returns empty for unconnected node', () => {
    const results = kgGetEdges(fixtureState, { nodeId: 'r1' });
    expect(results).toHaveLength(0);
  });
});

describe('buildAlwaysContext', () => {
  it('returns confirmed values and goals only', () => {
    const result = buildAlwaysContext(fixtureState);
    expect(result.every((n) => n.status === 'confirmed')).toBe(true);
    expect(result.every((n) => n.type === 'value' || n.type === 'goal')).toBe(true);
  });

  it('excludes proposed goals', () => {
    const result = buildAlwaysContext(fixtureState);
    expect(result.some((n) => n.id === 'g2')).toBe(false);
  });

  it('includes confirmed goals', () => {
    const result = buildAlwaysContext(fixtureState);
    expect(result.some((n) => n.id === 'g1')).toBe(true);
  });
});

describe('buildScoredContext', () => {
  it('returns nodes scored and capped by maxNodes', () => {
    const config = { ...DEFAULT_CONTEXT_CONFIG, maxNodes: 2 };
    const result = buildScoredContext(fixtureState, 'productivity', config);
    expect(result.length).toBeLessThanOrEqual(2);
  });

  it('favors nodes with matching tags', () => {
    const config = { ...DEFAULT_CONTEXT_CONFIG, maxNodes: 10 };
    const result = buildScoredContext(fixtureState, 'productivity', config);
    if (result.length > 0) {
      expect(result[0].tags).toContain('productivity');
    }
  });

  it('excludes rejected nodes', () => {
    const config = DEFAULT_CONTEXT_CONFIG;
    const result = buildScoredContext(fixtureState, 'health', config);
    expect(result.every((n) => n.status !== 'rejected')).toBe(true);
  });
});
