import { describe, it, expect } from 'vitest';
import { formatKnownPatternsBlock } from '../lib/ai/kg-patterns';

describe('formatKnownPatternsBlock', () => {
  it('returns empty string for no patterns', () => {
    expect(formatKnownPatternsBlock([])).toBe('');
  });
  it('returns empty string for non-confirmed patterns only', () => {
    expect(formatKnownPatternsBlock([
      { type: 'pattern', status: 'proposed', label: 'x', description: 'y' } as never,
    ])).toBe('');
  });
  it('lists confirmed patterns, capped at max', () => {
    const block = formatKnownPatternsBlock([
      { type: 'pattern', status: 'confirmed', label: 'Drops habits in deadline weeks', description: 'Consistent pattern' },
    ] as never);
    expect(block).toContain('Known patterns');
    expect(block).toContain('Drops habits in deadline weeks');
  });
  it('caps at max (default 6)', () => {
    const nodes = Array.from({ length: 10 }, (_, i) => ({
      type: 'pattern', status: 'confirmed', label: `Pattern ${i}`, description: `desc ${i}`,
    }));
    const block = formatKnownPatternsBlock(nodes as never);
    const lines = block.split('\n').filter(l => l.startsWith('-'));
    expect(lines.length).toBe(6);
  });
});
