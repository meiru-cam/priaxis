import { describe, it, expect } from 'vitest';
import { getSeasonEmoji } from '../lib/season-emoji';
import type { Season } from '../types/task';

const base: Season = {
  id: 's1', name: 'x', category: 'career', values: ['career'],
  startDate: '2026-01-01', status: 'active',
  createdAt: '2026-01-01T00:00:00Z',
};

describe('getSeasonEmoji', () => {
  it('returns the season emoji when set', () => {
    expect(getSeasonEmoji({ ...base, emoji: '🎓' })).toBe('🎓');
  });

  it('trims whitespace', () => {
    expect(getSeasonEmoji({ ...base, emoji: '  🚀  ' })).toBe('🚀');
  });

  it('falls back to value default for career', () => {
    expect(getSeasonEmoji(base)).toBe('🚀');
  });

  it('falls back to value default for curiosity', () => {
    expect(getSeasonEmoji({ ...base, values: ['curiosity'] })).toBe('🔭');
  });

  it('falls back to scroll for unknown value', () => {
    expect(getSeasonEmoji({ ...base, values: ['unknown'] })).toBe('📜');
  });

  it('uses values[0] when multi-value', () => {
    expect(getSeasonEmoji({ ...base, values: ['connect', 'career'] })).toBe('🤝');
  });

  it('treats empty string emoji as unset', () => {
    expect(getSeasonEmoji({ ...base, emoji: '' })).toBe('🚀');
  });
});
