import { describe, it, expect } from 'vitest';
import {
  appendNameToDod,
  removeNameFromDod,
  renameNameInDod,
} from '../stores/helpers/dod-sync';

describe('dod-sync helpers', () => {
  describe('appendNameToDod', () => {
    it('returns null when name is empty or whitespace', () => {
      expect(appendNameToDod('- foo', '')).toBeNull();
      expect(appendNameToDod('- foo', '   ')).toBeNull();
    });

    it('initializes empty/undefined DoD with the new line', () => {
      expect(appendNameToDod(undefined, 'foo')).toBe('- foo');
      expect(appendNameToDod('', 'foo')).toBe('- foo');
      expect(appendNameToDod('  \n  ', 'foo')).toBe('- foo');
    });

    it('appends to existing DoD with newline separator', () => {
      expect(appendNameToDod('- a', 'b')).toBe('- a\n- b');
      expect(appendNameToDod('- a\n- b', 'c')).toBe('- a\n- b\n- c');
    });

    it('collapses trailing newlines before appending', () => {
      expect(appendNameToDod('- a\n\n\n', 'b')).toBe('- a\n- b');
    });

    it('returns null when name is already present (idempotent)', () => {
      expect(appendNameToDod('- foo', 'foo')).toBeNull();
      expect(appendNameToDod('- foo\n- bar', 'bar')).toBeNull();
    });

    it('recognizes existing items regardless of bullet style', () => {
      expect(appendNameToDod('* foo', 'foo')).toBeNull();
      expect(appendNameToDod('• foo', 'foo')).toBeNull();
      expect(appendNameToDod('1. foo', 'foo')).toBeNull();
    });

    it('recognizes existing items with leading whitespace before bullet', () => {
      expect(appendNameToDod('  - foo', 'foo')).toBeNull();
    });

    it('trims the appended name', () => {
      expect(appendNameToDod('- a', '  foo  ')).toBe('- a\n- foo');
    });
  });

  describe('removeNameFromDod', () => {
    it('returns null when DoD or name is empty', () => {
      expect(removeNameFromDod(undefined, 'foo')).toBeNull();
      expect(removeNameFromDod('', 'foo')).toBeNull();
      expect(removeNameFromDod('- foo', '')).toBeNull();
      expect(removeNameFromDod('- foo', '   ')).toBeNull();
    });

    it('returns null when name is not in the DoD', () => {
      expect(removeNameFromDod('- foo', 'bar')).toBeNull();
    });

    it('removes the matching line and preserves the rest', () => {
      expect(removeNameFromDod('- a\n- b\n- c', 'b')).toBe('- a\n- c');
    });

    it('removes the first match only when duplicates exist', () => {
      expect(removeNameFromDod('- foo\n- foo', 'foo')).toBe('- foo');
    });

    it('removes a line regardless of bullet style', () => {
      expect(removeNameFromDod('- a\n* foo\n- b', 'foo')).toBe('- a\n- b');
      expect(removeNameFromDod('- a\n1. foo\n- b', 'foo')).toBe('- a\n- b');
    });

    it('removes a line with leading whitespace before the bullet', () => {
      expect(removeNameFromDod('- a\n  - foo\n- b', 'foo')).toBe('- a\n- b');
    });

    it('trims the target name when matching', () => {
      expect(removeNameFromDod('- foo\n- bar', '  foo  ')).toBe('- bar');
    });
  });

  describe('renameNameInDod', () => {
    it('returns null when DoD is empty/undefined or names invalid', () => {
      expect(renameNameInDod(undefined, 'a', 'b')).toBeNull();
      expect(renameNameInDod('', 'a', 'b')).toBeNull();
      expect(renameNameInDod('- a', '', 'b')).toBeNull();
      expect(renameNameInDod('- a', 'a', '')).toBeNull();
      expect(renameNameInDod('- a', 'a', 'a')).toBeNull();
    });

    it('returns null when oldName is not in the DoD', () => {
      expect(renameNameInDod('- a\n- b', 'c', 'd')).toBeNull();
    });

    it('renames the matching line with default "- " prefix preserved', () => {
      expect(renameNameInDod('- a\n- b\n- c', 'b', 'BB')).toBe('- a\n- BB\n- c');
    });

    it('preserves the original bullet style', () => {
      expect(renameNameInDod('* foo', 'foo', 'bar')).toBe('* bar');
      expect(renameNameInDod('• foo', 'foo', 'bar')).toBe('• bar');
      expect(renameNameInDod('1. foo', 'foo', 'bar')).toBe('1. bar');
    });

    it('renames only the first match when duplicates exist', () => {
      expect(renameNameInDod('- foo\n- foo', 'foo', 'bar')).toBe('- bar\n- foo');
    });

    it('handles leading whitespace before the bullet', () => {
      // Normalizes to canonical "- " prefix (leading whitespace dropped).
      expect(renameNameInDod('- a\n  - foo\n- b', 'foo', 'bar')).toBe('- a\n- bar\n- b');
    });

    it('trims both names when matching and writing', () => {
      expect(renameNameInDod('- foo', '  foo  ', '  bar  ')).toBe('- bar');
    });
  });
});
