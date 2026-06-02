import { describe, it, expect } from 'vitest';
import { parseAIJson } from '../lib/ai/parse-json';

describe('parseAIJson', () => {
  it('parses clean JSON', () => {
    const result = parseAIJson<{ name: string }>('{"name": "test"}');
    expect(result).toEqual({ name: 'test' });
  });

  it('strips markdown fences', () => {
    const result = parseAIJson<{ a: number }>('```json\n{"a": 1}\n```');
    expect(result).toEqual({ a: 1 });
  });

  it('strips fences without language tag', () => {
    const result = parseAIJson<{ a: number }>('```\n{"a": 1}\n```');
    expect(result).toEqual({ a: 1 });
  });

  it('extracts JSON from surrounding prose', () => {
    const result = parseAIJson<{ a: number }>('Here is the result: {"a": 1} hope that helps!');
    expect(result).toEqual({ a: 1 });
  });

  it('repairs truncated JSON (missing closing braces)', () => {
    const result = parseAIJson<{ a: { b: number } }>('{"a": {"b": 1}');
    expect(result).toEqual({ a: { b: 1 } });
  });

  it('repairs trailing commas', () => {
    const result = parseAIJson<{ a: number[] }>('{"a": [1, 2, ]}');
    expect(result).toEqual({ a: [1, 2] });
  });

  it('returns null for empty input', () => {
    expect(parseAIJson('')).toBeNull();
    expect(parseAIJson('   ')).toBeNull();
  });

  it('returns null for garbage input', () => {
    expect(parseAIJson('not json at all')).toBeNull();
  });

  it('returns null for truncated input with no closing brace', () => {
    // parseAIJson requires at least {…} boundaries to attempt repair
    expect(parseAIJson('{"summary": "incomplete')).toBeNull();
  });

  it('handles nested arrays and objects', () => {
    const input = '{"items": [{"name": "a"}, {"name": "b"}]}';
    const result = parseAIJson<{ items: { name: string }[] }>(input);
    expect(result?.items).toHaveLength(2);
  });
});
