// src/__tests__/reflection-period.test.ts
import { describe, it, expect } from 'vitest';
import {
  dateKeyFor,
  parseDateKey,
  prevDateKey,
  nextDateKey,
  rangeForKey,
} from '../lib/reflection-period';

describe('reflection-period helpers', () => {
  // Wed 2026-05-06 is in ISO Week 19, May (2026-05), Q2 (2026-Q2), year 2026
  const d = new Date('2026-05-06T12:00:00Z');

  describe('dateKeyFor', () => {
    it('formats day key as YYYY-MM-DD', () => {
      expect(dateKeyFor('day', d)).toBe('2026-05-06');
    });
    it('formats week key as YYYY-Www (ISO, Monday-anchored)', () => {
      expect(dateKeyFor('week', d)).toBe('2026-W19');
    });
    it('formats month key as YYYY-MM', () => {
      expect(dateKeyFor('month', d)).toBe('2026-05');
    });
    it('formats quarter key as YYYY-Qq', () => {
      expect(dateKeyFor('quarter', d)).toBe('2026-Q2');
    });
    it('formats year key as YYYY', () => {
      expect(dateKeyFor('year', d)).toBe('2026');
    });
  });

  describe('parseDateKey', () => {
    it('parses day', () => {
      const r = parseDateKey('2026-05-06');
      expect(r.period).toBe('day');
      expect(r.range.start.toISOString().slice(0, 10)).toBe('2026-05-06');
      expect(r.range.end.toISOString().slice(0, 10)).toBe('2026-05-06');
    });
    it('parses week (Mon → Sun)', () => {
      const r = parseDateKey('2026-W19');
      expect(r.period).toBe('week');
      expect(r.range.start.toISOString().slice(0, 10)).toBe('2026-05-04');
      expect(r.range.end.toISOString().slice(0, 10)).toBe('2026-05-10');
    });
    it('parses month', () => {
      const r = parseDateKey('2026-05');
      expect(r.period).toBe('month');
      expect(r.range.start.toISOString().slice(0, 10)).toBe('2026-05-01');
      expect(r.range.end.toISOString().slice(0, 10)).toBe('2026-05-31');
    });
    it('parses quarter', () => {
      const r = parseDateKey('2026-Q2');
      expect(r.period).toBe('quarter');
      expect(r.range.start.toISOString().slice(0, 10)).toBe('2026-04-01');
      expect(r.range.end.toISOString().slice(0, 10)).toBe('2026-06-30');
    });
    it('parses year', () => {
      const r = parseDateKey('2026');
      expect(r.period).toBe('year');
      expect(r.range.start.toISOString().slice(0, 10)).toBe('2026-01-01');
      expect(r.range.end.toISOString().slice(0, 10)).toBe('2026-12-31');
    });
    it('throws on invalid key', () => {
      expect(() => parseDateKey('garbage')).toThrow();
    });
  });

  describe('prev/next', () => {
    it('weekly nav crosses year boundary', () => {
      // 2025 has only 52 ISO weeks (Jan 1 2025 = Wed, Dec 31 2025 = Wed — neither is Thursday)
      expect(prevDateKey('week', '2026-W01')).toBe('2025-W52');
      // 2026 has 53 ISO weeks (Jan 1 2026 = Thursday → long ISO year)
      expect(nextDateKey('week', '2026-W52')).toBe('2026-W53');
      expect(nextDateKey('week', '2026-W53')).toBe('2027-W01');
    });
    it('day prev/next', () => {
      expect(prevDateKey('day', '2026-01-01')).toBe('2025-12-31');
      expect(nextDateKey('day', '2026-12-31')).toBe('2027-01-01');
    });
    it('month prev/next', () => {
      expect(prevDateKey('month', '2026-01')).toBe('2025-12');
      expect(nextDateKey('month', '2026-12')).toBe('2027-01');
    });
    it('quarter prev/next', () => {
      expect(prevDateKey('quarter', '2026-Q1')).toBe('2025-Q4');
      expect(nextDateKey('quarter', '2026-Q4')).toBe('2027-Q1');
    });
    it('year prev/next', () => {
      expect(prevDateKey('year', '2026')).toBe('2025');
      expect(nextDateKey('year', '2026')).toBe('2027');
    });
  });

  describe('rangeForKey alias of parseDateKey().range', () => {
    it('returns the same range', () => {
      const a = rangeForKey('2026-05');
      const b = parseDateKey('2026-05').range;
      expect(a.start.getTime()).toBe(b.start.getTime());
      expect(a.end.getTime()).toBe(b.end.getTime());
    });
  });
});
