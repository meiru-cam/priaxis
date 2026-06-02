// tests/features/memory-precedent.test.ts
import { describe, it, expect } from 'vitest';
import { buildWeeklySituationQuery, formatPrecedentBlock } from '../../src/lib/ai/memory-precedent';

describe('buildWeeklySituationQuery', () => {
  it('summarizes completed tasks and active quests into a query string', () => {
    const q = buildWeeklySituationQuery({
      completedTasks: [{ name: 'A' }, { name: 'B' }],
      activeQuests: [{ name: 'Q', progress: 50 }],
    } as any);
    expect(q).toContain('A');
    expect(q).toContain('B');
    expect(q).toContain('Q');
  });
});

describe('formatPrecedentBlock', () => {
  it('returns a non-empty "Past precedent" block listing each case', () => {
    const block = formatPrecedentBlock([
      { situationText: 'Last May: shipped X', outcomeText: 'Quest +20%' },
      { situationText: 'Prior week: blocked on Y', outcomeText: '' },
    ] as any);
    expect(block).toContain('Past precedent');
    expect(block).toContain('shipped X');
    expect(block).toContain('blocked on Y');
  });
  it('returns empty string for no cases (so the prompt is unchanged)', () => {
    expect(formatPrecedentBlock([])).toBe('');
    expect(formatPrecedentBlock(undefined as any)).toBe('');
  });
});
