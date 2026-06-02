// src/lib/skill-value-classifier.ts
//
// Rule-based first-pass classifier for skill name → ValueTag. Used by:
//   • PersonalSkillEntry backfill migration (one-time pass over the registry)
//   • ensureSkill at creation time
//   • addSkillXP fallback when adding a brand-new skill
//
// Order matters: rules are evaluated top-down. The first matching value tag
// wins. Multi-keyword names like "Engineering Communication" resolve to the
// earlier rule (career, because "engineering" appears before connect rules).
//
// This is a heuristic — unknown names return `undefined`, signalling the
// caller to either prompt the user, defer to LLM, or leave the entry
// untagged so the read-time fallback bucket picks it up.

import type { ValueTag } from '../types/reflection';

interface Rule {
  tag: ValueTag;
  keywords: readonly string[];
}

/** Ordered rule list. Each keyword is matched case-insensitively as a substring. */
const RULES: readonly Rule[] = [
  {
    tag: 'career',
    keywords: [
      'engineering',
      'leadership',
      'strategy',
      'systems',
      'management',
      'operations',
      'executive',
      'product',
      'job',
    ],
  },
  {
    tag: 'curiosity',
    keywords: [
      'writing',
      'research',
      'reading',
      'learning',
      'analysis',
      'study',
      'science',
      'curiosity',
    ],
  },
  {
    tag: 'connect',
    keywords: [
      'communication',
      'empathy',
      'listening',
      'compassion',
      'relationship',
      'community',
      'social',
      'connect',
      'network',
    ],
  },
  {
    tag: 'finance',
    keywords: ['budget', 'invest', 'money', 'finance', 'financial', 'frugal', 'trading'],
  },
  {
    tag: 'adventure',
    keywords: [
      // Stems used so conjugations like "Hiking" / "Climbing" still match.
      'hik',
      'travel',
      'outdoor',
      'sport',
      'risk',
      'exploration',
      'adventure',
      'climb',
    ],
  },
];

/**
 * Classify a skill name into a top-level ValueTag using rule-based keyword
 * matching. Returns `undefined` when no rule matches — the caller decides
 * whether to leave it untagged (read-time fallback) or defer to a heavier
 * classifier (LLM).
 */
export function classifySkillToValue(name: string): ValueTag | undefined {
  const trimmed = name.trim().toLowerCase();
  if (trimmed.length === 0) return undefined;
  for (const rule of RULES) {
    for (const kw of rule.keywords) {
      if (trimmed.includes(kw)) return rule.tag;
    }
  }
  return undefined;
}
