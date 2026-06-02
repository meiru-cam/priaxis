import { describe, it, expect, beforeEach } from 'vitest';
import { useJournalStore } from '../stores/journal-store';

const initial = useJournalStore.getState();

function weeklyDraft(id: string, date: string) {
  return {
    id,
    type: 'weekly' as const,
    date,                         // week-start; NO weekStartDate (matches bridge output)
    draftStatus: 'pending' as const,
    isDraft: true,
    aiGenerated: true,
    createdAt: '2026-05-25T00:00:00.000Z',
    updatedAt: '2026-05-25T00:00:00.000Z',
    rawInput: { date, type: 'weekly', tasks: { completed: [], missed: [] }, habits: [], activeQuests: [], dailySuccesses: [] },
    aiOutput: { challenges: 'busy week', nextWeekAdjustments: 'rest more', mood: 'great', satisfaction: 3 },
    traceId: 'tw1',
  };
}

describe('journal-store weekly draft resolution (C1 regression)', () => {
  beforeEach(() => useJournalStore.setState(initial, true));

  it('saveDraftAsEntry on a weekly draft marks it saved and creates NO daily entry', () => {
    const d = weeklyDraft('rd_w1', '2026-05-18');
    useJournalStore.getState().addReviewDraft(d as never);

    useJournalStore.getState().saveDraftAsEntry('rd_w1', { challenges: 'edited', mood: 'great' });

    const drafts = useJournalStore.getState().getReviewDrafts();
    expect(drafts.find((x) => x.id === 'rd_w1')?.draftStatus).toBe('saved');
    // No daily entry should have been created for the week-start date.
    expect(useJournalStore.getState().reviews.day.find((r) => r.dateKey === '2026-05-18')).toBeUndefined();
  });

  it('addReviewDraft dedupes weekly drafts by date (not by absent weekStartDate)', () => {
    useJournalStore.getState().addReviewDraft(weeklyDraft('rd_a', '2026-05-18') as never);
    useJournalStore.getState().addReviewDraft(weeklyDraft('rd_b', '2026-05-11') as never);
    const weeklies = useJournalStore.getState().getReviewDrafts().filter((x) => x.type === 'weekly');
    expect(weeklies).toHaveLength(2); // different dates → two drafts, not collapsed into one
  });
});
