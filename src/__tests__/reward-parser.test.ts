import { describe, it, expect } from 'vitest';
import { parseRewardTexts } from '../lib/reward-parser';

describe('parseRewardTexts', () => {
  it('keeps price markers in the object instead of extracting them as quantities', () => {
    // "100/pp" is a per-person price, not a stack of 100 meals. Without this
    // guard the badge rendered as "x100" and the name as "/pp meal".
    const [parsed] = parseRewardTexts('eat 100/pp meal');
    expect(parsed.quantity).toBeUndefined();
    expect(parsed.unit).toBeUndefined();
    expect(parsed.object).toBe('100/pp meal');
    expect(parsed.verb).toBe('eat');
  });

  it.each([
    ['£20 lunch', '£20 lunch'],
    ['$15 coffee', '$15 coffee'],
    ['¥80 dinner', '¥80 dinner'],
    ['100/person buffet', '100/person buffet'],
  ])('treats %s as price-like and preserves the cost in the object', (input, expectedObject) => {
    const [parsed] = parseRewardTexts(input);
    expect(parsed.quantity).toBeUndefined();
    expect(parsed.object).toBe(expectedObject);
  });

  it('still extracts a real stack quantity when the unit is meaningful', () => {
    const [parsed] = parseRewardTexts('drink 2 coffees');
    expect(parsed.quantity).toBe(2);
    expect(parsed.verb).toBe('drink');
    expect(parsed.object).toBe('coffees');
  });

  it('extracts Chinese quantity-unit pairs', () => {
    const [parsed] = parseRewardTexts('吃3顿火锅');
    expect(parsed.quantity).toBe(3);
    expect(parsed.unit).toBe('顿');
    expect(parsed.object).toBe('火锅');
  });
});
