import { describe, it, expect } from 'vitest';
import { normalizeGratitude, type GratitudeItem } from '../types/journal';

describe('normalizeGratitude', () => {
  it('returns [] for null/undefined', () => {
    expect(normalizeGratitude(null)).toEqual([]);
    expect(normalizeGratitude(undefined)).toEqual([]);
  });

  it('coerces a legacy string[] to GratitudeItem[]', () => {
    const result = normalizeGratitude(['thank A', 'thank B']);
    expect(result).toEqual<GratitudeItem[]>([
      { content: 'thank A' },
      { content: 'thank B' },
    ]);
  });

  it('passes a GratitudeItem[] through unchanged', () => {
    const items: GratitudeItem[] = [{ content: 'x', category: 'connect' }, { content: 'y' }];
    expect(normalizeGratitude(items)).toEqual(items);
  });

  it('drops empty strings from a legacy array', () => {
    expect(normalizeGratitude(['a', '', 'b'])).toEqual([{ content: 'a' }, { content: 'b' }]);
  });

  it('handles malformed input gracefully', () => {
    expect(normalizeGratitude({} as unknown)).toEqual([]);
    expect(normalizeGratitude(42 as unknown)).toEqual([]);
  });
});
