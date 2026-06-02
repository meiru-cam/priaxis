/**
 * Task 14 — review.written telemetry emit tests.
 *
 * Verifies that:
 *  - addDailyEntry emits 'written' with entity.type === 'review', aiSuggested false,
 *    and no verdict for a plain user-authored daily review.
 *  - saveDraftAsEntry (AI-drafted) emits 'written' with aiSuggested true +
 *    verdict 'edited' when the saved content differs from the AI output.
 *  - saveDraftAsEntry (AI-drafted, unchanged) emits 'written' with verdict 'accepted'.
 *  - saveReview (period review: week/month/quarter/year) emits 'written' with
 *    entity.type === 'review' and aiSuggested false.
 *
 * Uses vi.spyOn (not vi.mock) because useJournalStore is a pre-init singleton.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as emitMod from '../../lib/telemetry/emit';
import { useJournalStore } from '../../stores/journal-store';
import type { DailySuccessEntry } from '../../types/journal';
import type { DailyReviewDraft } from '../../types/review-draft';
import type { Review } from '../../types/reflection';
import type { TelemetryAction, TelemetryEntityRef } from '../../lib/telemetry/types';

type EmitCall = [string, TelemetryEntityRef, TelemetryAction, Record<string, unknown>?];

const initial = useJournalStore.getState();

let spy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  useJournalStore.setState(initial);
  spy = vi.spyOn(emitMod, 'emitEntityEvent').mockImplementation(() => {});
});

afterEach(() => {
  spy.mockRestore();
});

function getCalls(): EmitCall[] {
  return spy.mock.calls as unknown as EmitCall[];
}

/** Build a minimal DailySuccessEntry. */
function makeDailyEntry(overrides: Partial<DailySuccessEntry> = {}): DailySuccessEntry {
  return {
    id: `ds_2026-05-22`,
    date: '2026-05-22',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    successes: [{ content: 'Shipped a feature' }],
    gratitude: [],
    adventures: [],
    excitements: [],
    affirmation: '',
    mood: 'great',
    energyLevel: 'medium',
    ...overrides,
  };
}

/**
 * Build a minimal DailyReviewDraft (AI-generated). The AI output has a
 * specific successes list so we can compare it to user edits.
 */
function makeDailyDraft(overrides: Partial<DailyReviewDraft> = {}): DailyReviewDraft {
  const base: DailyReviewDraft = {
    id: `draft_2026-05-22_${Math.random().toString(36).slice(2)}`,
    date: '2026-05-22',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    successes: [{ content: 'AI-suggested success' }],
    gratitude: [],
    adventures: [],
    excitements: [],
    affirmation: '',
    mood: 'great',
    energyLevel: 'medium',
    isDraft: true,
    aiGenerated: true,
    draftStatus: 'pending',
    type: 'daily',
    rawInput: {
      date: '2026-05-22',
      type: 'daily',
      tasks: { completed: [] },
      habits: [],
    },
    aiOutput: {
      successes: [{ content: 'AI-suggested success', category: 'work' }],
      mood: 'great',
    },
    ...overrides,
  };
  return base;
}

describe('review.written telemetry', () => {
  // -----------------------------------------------------------------------
  // addDailyEntry — plain user review (no AI)
  // -----------------------------------------------------------------------
  it('emits written on addDailyEntry with entity.type review', () => {
    useJournalStore.getState().addDailyEntry(makeDailyEntry());

    const writtenCalls = getCalls().filter((c) => c[2] === 'written');
    expect(writtenCalls).toHaveLength(1);
    expect(writtenCalls[0][1].type).toBe('review');
    expect(writtenCalls[0][0]).toBe('user');
  });

  it('emits written with aiSuggested false for a plain daily entry', () => {
    useJournalStore.getState().addDailyEntry(makeDailyEntry());

    const writtenCall = getCalls().find((c) => c[2] === 'written');
    expect(writtenCall).toBeDefined();
    const provenance = (writtenCall![3] as any)?.provenance;
    expect(provenance).toBeDefined();
    expect(provenance.aiSuggested).toBe(false);
  });

  it('does not include verdict for a plain daily entry (no AI)', () => {
    useJournalStore.getState().addDailyEntry(makeDailyEntry());

    const writtenCall = getCalls().find((c) => c[2] === 'written');
    const provenance = (writtenCall![3] as any)?.provenance;
    expect(provenance?.verdict).toBeUndefined();
  });

  // -----------------------------------------------------------------------
  // saveDraftAsEntry — AI-drafted, user modified content → 'edited'
  // -----------------------------------------------------------------------
  it('emits written with aiSuggested true for an AI draft save', () => {
    const draft = makeDailyDraft();
    useJournalStore.getState().addReviewDraft(draft);
    spy.mockClear();

    // User edits the successes text
    const userEdits: Record<string, unknown> = {
      successes: [{ content: 'My own success text (edited)' }],
      gratitude: [],
      adventures: [],
      excitements: [],
      affirmation: '',
      mood: 'great',
      energyLevel: 'medium',
    };
    useJournalStore.getState().saveDraftAsEntry(draft.id, userEdits);

    const writtenCalls = getCalls().filter((c) => c[2] === 'written');
    expect(writtenCalls).toHaveLength(1);
    const provenance = (writtenCalls[0][3] as any)?.provenance;
    expect(provenance).toBeDefined();
    expect(provenance.aiSuggested).toBe(true);
  });

  it('emits verdict edited when AI draft content is changed by the user', () => {
    const draft = makeDailyDraft();
    useJournalStore.getState().addReviewDraft(draft);
    spy.mockClear();

    const userEdits: Record<string, unknown> = {
      successes: [{ content: 'My own success text (edited)' }],
      gratitude: [],
      adventures: [],
      excitements: [],
      affirmation: '',
      mood: 'great',
      energyLevel: 'medium',
    };
    useJournalStore.getState().saveDraftAsEntry(draft.id, userEdits);

    const writtenCall = getCalls().find((c) => c[2] === 'written');
    const provenance = (writtenCall![3] as any)?.provenance;
    expect(provenance.verdict).toBe('edited');
  });

  it('emits verdict accepted when AI draft content is saved unchanged', () => {
    const draft = makeDailyDraft();
    useJournalStore.getState().addReviewDraft(draft);
    spy.mockClear();

    // User saves exactly what the AI suggested (successes + mood same)
    const userEdits: Record<string, unknown> = {
      successes: [{ content: 'AI-suggested success' }],
      gratitude: [],
      adventures: [],
      excitements: [],
      affirmation: '',
      mood: 'great',
      energyLevel: 'medium',
    };
    useJournalStore.getState().saveDraftAsEntry(draft.id, userEdits);

    const writtenCall = getCalls().find((c) => c[2] === 'written');
    const provenance = (writtenCall![3] as any)?.provenance;
    expect(provenance.verdict).toBe('accepted');
  });

  // -----------------------------------------------------------------------
  // saveReview — period review (week/month/quarter/year), plain user write
  // -----------------------------------------------------------------------
  it('emits written on saveReview with entity.type review', () => {
    const review: Review = {
      id: 'rev-week-2026-W20',
      period: 'week',
      dateKey: '2026-W20',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      successes: [{ content: 'Shipped Task 14' }],
      gratitude: [],
      adventures: [],
      excitements: [],
    };
    useJournalStore.getState().saveReview(review);

    const writtenCalls = getCalls().filter((c) => c[2] === 'written');
    expect(writtenCalls).toHaveLength(1);
    expect(writtenCalls[0][1].type).toBe('review');
    expect(writtenCalls[0][0]).toBe('user');
  });

  it('emits written with aiSuggested false for a period review', () => {
    const review: Review = {
      id: 'rev-month-2026-05',
      period: 'month',
      dateKey: '2026-05',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      successes: [],
      gratitude: [],
      adventures: [],
      excitements: [],
    };
    useJournalStore.getState().saveReview(review);

    const writtenCall = getCalls().find((c) => c[2] === 'written');
    const provenance = (writtenCall![3] as any)?.provenance;
    expect(provenance).toBeDefined();
    expect(provenance.aiSuggested).toBe(false);
    expect(provenance?.verdict).toBeUndefined();
  });
});
