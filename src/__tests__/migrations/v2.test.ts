import { describe, it, expect } from 'vitest';
import { migrateJournalV1ToV2 } from '../../stores/migrations/v2-mood-rename';

describe('migrateJournalV1ToV2 (mood vocabulary rename)', () => {
  it('remaps every old mood value in reviews.day', () => {
    const input = {
      reviews: {
        day: [
          { id: 'a', mood: 'great' },
          { id: 'b', mood: 'good' },
          { id: 'c', mood: 'okay' },
          { id: 'd', mood: 'low' },
          { id: 'e', mood: 'bad' },
        ],
        week: [],
        month: [],
        quarter: [],
        year: [],
      },
    };
    const out = migrateJournalV1ToV2(input);
    const moods = (out.reviews as { day: { mood: string }[] }).day.map((r) => r.mood);
    expect(moods).toEqual(['amazing', 'cool', 'great', 'happy', 'pleased']);
  });

  it('remaps moods across all non-day periods too', () => {
    const input = {
      reviews: {
        day: [],
        week: [{ id: 'w', mood: 'bad' }],
        month: [{ id: 'm', mood: 'great' }],
        quarter: [],
        year: [{ id: 'y', mood: 'low' }],
      },
    };
    const out = migrateJournalV1ToV2(input) as {
      reviews: Record<string, { mood: string }[]>;
    };
    expect(out.reviews.week[0].mood).toBe('pleased');
    expect(out.reviews.month[0].mood).toBe('amazing');
    expect(out.reviews.year[0].mood).toBe('happy');
  });

  it('remaps legacyWeeklyReviews[].mood', () => {
    const out = migrateJournalV1ToV2({
      legacyWeeklyReviews: [{ id: 'lw', mood: 'okay' }],
    }) as { legacyWeeklyReviews: { mood: string }[] };
    expect(out.legacyWeeklyReviews[0].mood).toBe('great');
  });

  it('remaps reviewDrafts[].mood and reviewDrafts[].aiOutput.mood', () => {
    const out = migrateJournalV1ToV2({
      reviewDrafts: [
        { id: 'dr', mood: 'low', aiOutput: { mood: 'great', successes: [] } },
      ],
    }) as { reviewDrafts: { mood: string; aiOutput: { mood: string } }[] };
    expect(out.reviewDrafts[0].mood).toBe('happy');
    expect(out.reviewDrafts[0].aiOutput.mood).toBe('amazing');
  });

  it('handles a draft with a null aiOutput without throwing', () => {
    const out = migrateJournalV1ToV2({
      reviewDrafts: [{ id: 'dr', mood: 'low', aiOutput: null }],
    }) as { reviewDrafts: { mood: string; aiOutput: unknown }[] };
    expect(out.reviewDrafts[0].mood).toBe('happy');
    expect(out.reviewDrafts[0].aiOutput).toBeNull();
  });

  it('leaves numeric reports.day[].averageMood untouched', () => {
    const out = migrateJournalV1ToV2({
      reports: { day: [{ id: 'rp', averageMood: 5 }] },
    }) as { reports: { day: { averageMood: number }[] } };
    expect(out.reports.day[0].averageMood).toBe(5);
  });

  it('leaves records without a mood field intact', () => {
    const out = migrateJournalV1ToV2({
      reviews: { day: [{ id: 'a', successes: [] }], week: [], month: [], quarter: [], year: [] },
    }) as { reviews: { day: Record<string, unknown>[] } };
    expect(out.reviews.day[0]).toEqual({ id: 'a', successes: [] });
  });

  it('is idempotent on already-new values EXCEPT the ambiguous `great` (documents why version-gating is required)', () => {
    // `great` is new-vocab middle-level, but ALSO old-vocab top-level. Running
    // the migration on already-migrated data re-maps it — which is exactly why
    // the store gates this on the v1→v2 version bump and never re-runs it.
    const out = migrateJournalV1ToV2({
      reviews: { day: [{ id: 'a', mood: 'great' }], week: [], month: [], quarter: [], year: [] },
    }) as { reviews: { day: { mood: string }[] } };
    expect(out.reviews.day[0].mood).toBe('amazing'); // re-mapped — do NOT run twice
  });

  it('returns {} for non-object input', () => {
    expect(migrateJournalV1ToV2(null)).toEqual({});
    expect(migrateJournalV1ToV2(undefined)).toEqual({});
  });
});
