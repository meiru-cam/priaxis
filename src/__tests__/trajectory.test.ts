import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { join } from 'path';
import { rmSync, existsSync, readFileSync } from 'fs';
import {
  getTrajectoryPath,
  appendTrajectoryEntry,
  readTrajectoryHistory,
} from '../../scripts/harness/trajectory.ts';
import type {
  ProposalEntry,
  OutcomeEntry,
} from '../../scripts/harness/trajectory.ts';

const TEST_TRAJ_DIR = join(import.meta.dirname, '../../runs/trajectories-test');

function makeProposalEntry(overrides: Partial<ProposalEntry> = {}): ProposalEntry {
  return {
    id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    type: 'proposal',
    kg_snapshot: {
      values: [{ id: 'v1', label: 'Deep Work', confidence: 0.9 }],
      goals: [{ id: 'g1', label: 'Ship MVP', confidence: 0.8 }],
      patterns: [],
    },
    app_context: {
      active_quests: 3,
      neglected_seasons: [],
      recent_completions: 5,
      days_since_synthesis: 2,
    },
    candidates: [
      {
        title: 'Add tests',
        rationale: 'Improve coverage',
        kg_evidence: ['v1'],
        category: 'incremental',
      },
    ],
    human_action: 'chosen',
    chosen_idx: 0,
    human_edit: null,
    rejection_reason: null,
    ...overrides,
  };
}

function makeOutcomeEntry(overrides: Partial<OutcomeEntry> = {}): OutcomeEntry {
  return {
    id: `out_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    type: 'outcome',
    run_id: 'run_001',
    verdict: 'PASS',
    rounds: 2,
    reward_components: {
      implementation_success: 1.0,
      rounds_needed: 2,
      code_quality_score: 0.85,
      value_alignment: 0.9,
      user_satisfaction: 0.8,
      retention_7d: 0.7,
    },
    ...overrides,
  };
}

describe('trajectory', () => {
  beforeEach(() => {
    if (existsSync(TEST_TRAJ_DIR)) {
      rmSync(TEST_TRAJ_DIR, { recursive: true, force: true });
    }
  });

  afterEach(() => {
    if (existsSync(TEST_TRAJ_DIR)) {
      rmSync(TEST_TRAJ_DIR, { recursive: true, force: true });
    }
  });

  describe('getTrajectoryPath', () => {
    it('returns correct path', () => {
      const result = getTrajectoryPath('/some/dir', '2026-04-03');
      expect(result).toBe('/some/dir/2026-04-03.jsonl');
    });
  });

  describe('appendTrajectoryEntry', () => {
    it('creates file and appends a proposal entry', () => {
      const filePath = getTrajectoryPath(TEST_TRAJ_DIR, '2026-04-03');
      const entry = makeProposalEntry();

      appendTrajectoryEntry(filePath, entry);

      expect(existsSync(filePath)).toBe(true);
      const content = readFileSync(filePath, 'utf8');
      const lines = content.trim().split('\n');
      expect(lines).toHaveLength(1);
      const parsed = JSON.parse(lines[0]);
      expect(parsed.type).toBe('proposal');
      expect(parsed.id).toBe(entry.id);
    });

    it('appends multiple entries as separate lines', () => {
      const filePath = getTrajectoryPath(TEST_TRAJ_DIR, '2026-04-03');
      const entry1 = makeProposalEntry({ id: 'prop_1' });
      const entry2 = makeOutcomeEntry({ id: 'out_1' });

      appendTrajectoryEntry(filePath, entry1);
      appendTrajectoryEntry(filePath, entry2);

      const content = readFileSync(filePath, 'utf8');
      const lines = content.trim().split('\n');
      expect(lines).toHaveLength(2);
      expect(JSON.parse(lines[0]).id).toBe('prop_1');
      expect(JSON.parse(lines[1]).id).toBe('out_1');
    });
  });

  describe('readTrajectoryHistory', () => {
    it('returns empty array when no files exist', () => {
      const result = readTrajectoryHistory(TEST_TRAJ_DIR, 7);
      expect(result).toEqual([]);
    });

    it('reads entries from existing JSONL files', () => {
      // Create a file for today
      const today = new Date().toISOString().slice(0, 10);
      const filePath = getTrajectoryPath(TEST_TRAJ_DIR, today);
      const entry = makeProposalEntry({ id: 'prop_today' });

      appendTrajectoryEntry(filePath, entry);

      const result = readTrajectoryHistory(TEST_TRAJ_DIR, 7);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('prop_today');
    });

    it('filters to only proposal entries', () => {
      const today = new Date().toISOString().slice(0, 10);
      const filePath = getTrajectoryPath(TEST_TRAJ_DIR, today);

      const proposal = makeProposalEntry({ id: 'prop_filter' });
      const outcome = makeOutcomeEntry({ id: 'out_filter' });

      appendTrajectoryEntry(filePath, proposal);
      appendTrajectoryEntry(filePath, outcome);

      const result = readTrajectoryHistory(TEST_TRAJ_DIR, 7);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('prop_filter');
      expect(result[0].type).toBe('proposal');
    });
  });
});
