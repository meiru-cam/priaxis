import { describe, it, expect } from 'vitest';
import { migrateJournalV0ToV1 } from '../../stores/migrations/v1-journal-reflection-merge';
import type { DailySuccessEntry, WeeklyReview } from '../../types/journal';

describe('migrateJournalV0ToV1', () => {
    it('migrates dailySuccessJournal → reviews.day with excitements: []', () => {
        const entry: DailySuccessEntry = {
            id: 'd1',
            date: '2026-05-06',
            createdAt: '2026-05-06',
            updatedAt: '2026-05-06',
            successes: [{ content: 'shipped audit', category: 'work' }],
            gratitude: [{ content: 'M cooked dinner' }],
            adventures: [],
            affirmation: 'I can ship hard things.',
            mood: 'cool',
            energyLevel: 'high',
        };
        const next = migrateJournalV0ToV1({ dailySuccessJournal: [entry], weeklyReviews: [] });
        expect(next.reviews.day).toHaveLength(1);
        const r = next.reviews.day[0];
        expect(r.id).toBe('d1');
        expect(r.period).toBe('day');
        expect(r.dateKey).toBe('2026-05-06');
        expect(r.successes[0].content).toBe('shipped audit');
        expect(r.excitements).toEqual([]); // new field, defaulted empty
        expect(r.mood).toBe('cool');
        expect(r.energyLevel).toBe('high');
    });

    it('preserves old weeklyReviews into legacyWeeklyReviews verbatim (no auto-mapping)', () => {
        const wr = {
            id: 'w1',
            weekStartDate: '2026-05-04',
            weekEndDate: '2026-05-10',
            /* …shape doesn't matter */
        } as WeeklyReview;
        const next = migrateJournalV0ToV1({ dailySuccessJournal: [], weeklyReviews: [wr] });
        expect(next.legacyWeeklyReviews).toEqual([wr]);
        expect(next.reviews.week).toEqual([]);
    });

    it('initialises all reviews + reports buckets to empty arrays', () => {
        const next = migrateJournalV0ToV1({});
        expect(next.reviews).toEqual({ day: [], week: [], month: [], quarter: [], year: [] });
        expect(next.reports).toEqual({ day: [], week: [], month: [], quarter: [], year: [] });
        expect(next.legacyWeeklyReviews).toEqual([]);
    });

    it('removes legacy state fields from the returned shape', () => {
        const next = migrateJournalV0ToV1({ dailySuccessJournal: [], weeklyReviews: [] });
        expect((next as { dailySuccessJournal?: unknown }).dailySuccessJournal).toBeUndefined();
        expect((next as { weeklyReviews?: unknown }).weeklyReviews).toBeUndefined();
    });

    it('preserves moodNote as excess property', () => {
        const entry: DailySuccessEntry = {
            id: 'd1', date: '2026-05-06', createdAt: '2026-05-06', updatedAt: '2026-05-06',
            successes: [], gratitude: [], adventures: [],
            affirmation: 'x', mood: 'cool', energyLevel: 'high',
            moodNote: 'Felt strong after morning run',
        };
        const next = migrateJournalV0ToV1({ dailySuccessJournal: [entry], weeklyReviews: [] });
        expect((next.reviews.day[0] as { moodNote?: string }).moodNote).toBe('Felt strong after morning run');
    });

    it('preserves draft flags (isDraft, aiGenerated, draftStatus)', () => {
        const entry: DailySuccessEntry = {
            id: 'd1', date: '2026-05-06', createdAt: '2026-05-06', updatedAt: '2026-05-06',
            successes: [], gratitude: [], adventures: [],
            affirmation: '', mood: 'cool', energyLevel: 'high',
            isDraft: true, aiGenerated: true, draftStatus: 'pending',
        };
        const next = migrateJournalV0ToV1({ dailySuccessJournal: [entry], weeklyReviews: [] });
        expect(next.reviews.day[0].isDraft).toBe(true);
        expect(next.reviews.day[0].aiGenerated).toBe(true);
        expect(next.reviews.day[0].draftStatus).toBe('pending');
    });

    it('collapses empty-string affirmation to undefined', () => {
        const entry: DailySuccessEntry = {
            id: 'd1', date: '2026-05-06', createdAt: '2026-05-06', updatedAt: '2026-05-06',
            successes: [], gratitude: [], adventures: [],
            affirmation: '', mood: 'cool', energyLevel: 'high',
        };
        const next = migrateJournalV0ToV1({ dailySuccessJournal: [entry], weeklyReviews: [] });
        expect(next.reviews.day[0].affirmation).toBeUndefined();
    });

    it('preserves order of multiple entries', () => {
        const entries: DailySuccessEntry[] = ['d1', 'd2', 'd3'].map((id, i) => ({
            id, date: `2026-05-0${i + 1}`, createdAt: '', updatedAt: '',
            successes: [], gratitude: [], adventures: [], affirmation: '',
            mood: 'cool' as const, energyLevel: 'high' as const,
        }));
        const next = migrateJournalV0ToV1({ dailySuccessJournal: entries, weeklyReviews: [] });
        expect(next.reviews.day.map((r) => r.id)).toEqual(['d1', 'd2', 'd3']);
    });

    it('preserves successes[].category as excess property (mirrors in-store shim)', () => {
        const entry: DailySuccessEntry = {
            id: 'd1', date: '2026-05-06', createdAt: '', updatedAt: '',
            successes: [{ content: 'shipped audit', category: 'work' }],
            gratitude: [], adventures: [], affirmation: '',
            mood: 'cool', energyLevel: 'high',
        };
        const next = migrateJournalV0ToV1({ dailySuccessJournal: [entry], weeklyReviews: [] });
        expect((next.reviews.day[0].successes[0] as { category?: string }).category).toBe('work');
    });
});
