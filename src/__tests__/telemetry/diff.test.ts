import { describe, it, expect } from 'vitest';
import { computeDiff } from '../../lib/telemetry/diff';

describe('computeDiff', () => {
  it('returns only changed tracked fields as {from,to}', () => {
    const before = { name: 'A', important: false, effort: 'quick' };
    const after = { name: 'B', important: false };
    expect(computeDiff(before, after, ['name', 'important', 'effort'] as const))
      .toEqual({ name: { from: 'A', to: 'B' } });
  });
  it('ignores fields not present in `after`', () => {
    const before = { name: 'A', effort: 'quick' };
    expect(computeDiff(before, { effort: 'quick' }, ['name', 'effort'] as const)).toBeUndefined();
  });
  it('returns undefined when nothing tracked changed', () => {
    expect(computeDiff({ a: 1 }, { a: 1 }, ['a'] as const)).toBeUndefined();
  });
});
