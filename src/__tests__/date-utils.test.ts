import { describe, it, expect } from 'vitest';
import { formatShortDate } from '../lib/date-utils';

describe('formatShortDate', () => {
  it('formats a YYYY-MM-DD string as "Mon D"', () => {
    expect(formatShortDate('2026-06-01')).toBe('Jun 1');
  });

  it('formats zero-padded months and two-digit days', () => {
    expect(formatShortDate('2026-01-15')).toBe('Jan 15');
  });

  it('returns an empty string for falsy input', () => {
    expect(formatShortDate('')).toBe('');
    expect(formatShortDate(undefined)).toBe('');
  });

  it('returns an empty string for malformed input', () => {
    expect(formatShortDate('not-a-date')).toBe('');
  });

  it('returns an empty string for invalid day-of-month (e.g., Feb 30)', () => {
    expect(formatShortDate('2026-02-30')).toBe('');
  });

  it('returns an empty string for invalid month (e.g., month 13)', () => {
    expect(formatShortDate('2026-13-01')).toBe('');
  });
});
