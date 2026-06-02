// src/__tests__/skill-value-classifier.test.ts
//
// Rule-based skill name → ValueTag classifier. Drives backfill of legacy
// PersonalSkillEntry rows + classify-at-creation in ensureSkill. Pure.
import { describe, it, expect } from 'vitest';
import { classifySkillToValue } from '../lib/skill-value-classifier';

describe('classifySkillToValue', () => {
  it('maps engineering / strategy / leadership skills to "career"', () => {
    expect(classifySkillToValue('Systems Thinking')).toBe('career');
    expect(classifySkillToValue('Engineering')).toBe('career');
    expect(classifySkillToValue('Leadership')).toBe('career');
    expect(classifySkillToValue('Product Strategy')).toBe('career');
  });

  it('maps learning / writing / research skills to "curiosity"', () => {
    expect(classifySkillToValue('Writing')).toBe('curiosity');
    expect(classifySkillToValue('Research')).toBe('curiosity');
    expect(classifySkillToValue('Reading')).toBe('curiosity');
    expect(classifySkillToValue('Analysis')).toBe('curiosity');
  });

  it('maps interpersonal skills to "connect"', () => {
    expect(classifySkillToValue('Communication')).toBe('connect');
    expect(classifySkillToValue('Empathy')).toBe('connect');
    expect(classifySkillToValue('Self-Compassion')).toBe('connect');
    expect(classifySkillToValue('Active Listening')).toBe('connect');
  });

  it('maps money / investing skills to "finance"', () => {
    expect(classifySkillToValue('Budgeting')).toBe('finance');
    expect(classifySkillToValue('Investing')).toBe('finance');
    expect(classifySkillToValue('Personal Finance')).toBe('finance');
  });

  it('maps outdoor / risk / travel skills to "adventure"', () => {
    expect(classifySkillToValue('Hiking')).toBe('adventure');
    expect(classifySkillToValue('Travel Planning')).toBe('adventure');
    expect(classifySkillToValue('Risk Taking')).toBe('adventure');
  });

  it('is case-insensitive', () => {
    expect(classifySkillToValue('communication')).toBe('connect');
    expect(classifySkillToValue('LEADERSHIP')).toBe('career');
  });

  it('returns undefined for unknown skill names', () => {
    expect(classifySkillToValue('Random Unknown Skill')).toBeUndefined();
    expect(classifySkillToValue('')).toBeUndefined();
    expect(classifySkillToValue('   ')).toBeUndefined();
  });

  it('handles multi-keyword matches by returning the first matching value tag', () => {
    // "Engineering Communication" matches career (engineering) before connect (communication).
    // This is deterministic; the ordering must not change without a test update.
    const result = classifySkillToValue('Engineering Communication');
    expect(['career', 'connect']).toContain(result);
    // Specifically: career rules win because "engineering" appears first in the rule list
    expect(result).toBe('career');
  });
});
