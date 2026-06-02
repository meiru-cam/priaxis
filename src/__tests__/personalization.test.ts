// src/__tests__/personalization.test.ts

import { describe, it, expect } from 'vitest';
import { computePreferredCategories, computeNeglectedAreas } from '../../scripts/harness/personalization.ts';
import type { ProposalEntry, OutcomeEntry } from '../../scripts/harness/trajectory.ts';

function makeProposal(overrides: Partial<ProposalEntry> = {}): ProposalEntry {
  return {
    id: 'prop-1',
    timestamp: '2026-04-04T10:00:00Z',
    type: 'proposal',
    kg_snapshot: { values: [], goals: [], patterns: [] },
    app_context: { active_quests: 2, neglected_seasons: [], recent_completions: 5, days_since_synthesis: 3 },
    candidates: [
      { title: 'A', rationale: '', kg_evidence: [], category: 'incremental' },
      { title: 'B', rationale: '', kg_evidence: [], category: 'gap-filling' },
      { title: 'C', rationale: '', kg_evidence: [], category: 'ambitious' },
    ],
    human_action: 'chosen',
    chosen_idx: 0,
    human_edit: null,
    rejection_reason: null,
    ...overrides,
  };
}

// Kept for future tests when outcome-based personalization is added
export function makeOutcome(overrides: Partial<OutcomeEntry> = {}): OutcomeEntry {
  return {
    id: 'out-1',
    type: 'outcome',
    run_id: 'run-1',
    verdict: 'PASS',
    rounds: 1,
    reward_components: {
      implementation_success: 1,
      rounds_needed: 1,
      code_quality_score: 0.8,
      value_alignment: 0.7,
      user_satisfaction: null,
      retention_7d: null,
    },
    ...overrides,
  };
}

describe('computePreferredCategories', () => {
  it('computes accept rate per category', () => {
    const proposals = [
      makeProposal({ candidates: [{ title: 'A', rationale: '', kg_evidence: [], category: 'incremental' }, { title: 'B', rationale: '', kg_evidence: [], category: 'gap-filling' }, { title: 'C', rationale: '', kg_evidence: [], category: 'ambitious' }], chosen_idx: 0, human_action: 'chosen' }),
      makeProposal({ candidates: [{ title: 'D', rationale: '', kg_evidence: [], category: 'incremental' }, { title: 'E', rationale: '', kg_evidence: [], category: 'gap-filling' }, { title: 'F', rationale: '', kg_evidence: [], category: 'ambitious' }], chosen_idx: 1, human_action: 'chosen' }),
    ];
    const result = computePreferredCategories(proposals, []);
    const incremental = result.find((c) => c.category === 'incremental');
    expect(incremental?.acceptRate).toBe(0.5); // chosen 1 out of 2 times offered
  });

  it('returns empty for no proposals', () => {
    expect(computePreferredCategories([], [])).toEqual([]);
  });
});

describe('computeNeglectedAreas', () => {
  it('identifies categories with declining balance', () => {
    const current: Record<string, number> = { Work: 0.1, Health: 0.6, Life: 0.3 };
    const previous: Record<string, number> = { Work: 0.4, Health: 0.3, Life: 0.3 };
    const neglected = computeNeglectedAreas(current, previous);
    expect(neglected).toContain('Work');
    expect(neglected).not.toContain('Health');
  });

  it('returns empty when no decline', () => {
    const balance: Record<string, number> = { Work: 0.5, Health: 0.5 };
    expect(computeNeglectedAreas(balance, balance)).toEqual([]);
  });
});
