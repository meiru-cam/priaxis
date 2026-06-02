import { describe, it, expect } from 'vitest';
import { getDeadlineState, URGENT_DEADLINE_DAYS } from '../lib/season-deadline';

// Use a local-anchored Date so the test is timezone-stable. Components
// (getFullYear/Month/Date) on this Date will always read May 7 2026 local.
const TODAY = new Date(2026, 4, 7);

describe('URGENT_DEADLINE_DAYS', () => {
  it('is 21', () => {
    expect(URGENT_DEADLINE_DAYS).toBe(21);
  });
});

describe('getDeadlineState', () => {
  it('returns none when endDate is undefined', () => {
    expect(getDeadlineState(undefined, TODAY)).toEqual({ kind: 'none' });
  });

  it('returns none for malformed endDate', () => {
    expect(getDeadlineState('not-a-date', TODAY)).toEqual({ kind: 'none' });
  });

  it('returns normal for >21 days out', () => {
    const state = getDeadlineState('2026-12-31', TODAY);
    expect(state.kind).toBe('normal');
    if (state.kind === 'normal') expect(state.daysRemaining).toBeGreaterThan(21);
  });

  it('returns urgent for deadlines within 21 days', () => {
    const state = getDeadlineState('2026-05-15', TODAY); // 8 days
    expect(state.kind).toBe('urgent');
    if (state.kind === 'urgent') expect(state.daysRemaining).toBe(8);
  });

  it('returns urgent at exactly 21 days', () => {
    const state = getDeadlineState('2026-05-28', TODAY);
    expect(state.kind).toBe('urgent');
    if (state.kind === 'urgent') expect(state.daysRemaining).toBe(21);
  });

  it('returns normal at 22 days (just past urgent threshold)', () => {
    expect(getDeadlineState('2026-05-29', TODAY).kind).toBe('normal');
  });

  it('returns overdue for past dates', () => {
    const state = getDeadlineState('2026-04-30', TODAY);
    expect(state.kind).toBe('overdue');
    if (state.kind === 'overdue') expect(state.daysOverdue).toBe(7);
  });

  it('returns urgent for today (0 days)', () => {
    expect(getDeadlineState('2026-05-07', TODAY).kind).toBe('urgent');
  });
});
