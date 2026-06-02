import { describe, it, expect } from 'vitest';
import { computeStoryPath } from '../lib/story-path';

describe('computeStoryPath', () => {
  it('returns one node when questCount = 1', () => {
    const result = computeStoryPath(1, 0);
    expect(result.nodes).toHaveLength(1);
    expect(result.full).toMatch(/^M /);
    expect(result.active).toBeTruthy();
  });

  it('returns 6 nodes for questCount = 6 with windowSize 6', () => {
    const result = computeStoryPath(6, 3, 6);
    expect(result.nodes).toHaveLength(6);
  });

  it('caps at windowSize when questCount exceeds it', () => {
    const result = computeStoryPath(12, 3, 6);
    expect(result.nodes).toHaveLength(6);
  });

  it('produces deterministic output for same input', () => {
    const a = computeStoryPath(8, 4);
    const b = computeStoryPath(8, 4);
    expect(a.full).toBe(b.full);
    expect(a.nodes).toEqual(b.nodes);
  });

  it('produces empty active path when activeIndex === -1', () => {
    const result = computeStoryPath(3, -1);
    expect(result.active).toBe('');
  });

  it('active path equals full path when activeIndex === questCount - 1', () => {
    const result = computeStoryPath(3, 2);
    expect(result.active).toBe(result.full);
  });

  it('node x positions are monotonically increasing', () => {
    const result = computeStoryPath(6, 0, 6);
    for (let i = 1; i < result.nodes.length; i++) {
      expect(result.nodes[i].x).toBeGreaterThan(result.nodes[i - 1].x);
    }
  });
});
