/**
 * v1 — Weekly → Reflection merge.
 *
 * The journal store previously had two top-level arrays:
 *   - `dailySuccessJournal: DailySuccessEntry[]`
 *   - `weeklyReviews: WeeklyReview[]`
 *
 * This migration replaces them with period-keyed records:
 *   - `reviews: Record<ReflectionPeriod, Review[]>` (day/week/month/quarter/year)
 *   - `reports: Record<ReflectionPeriod, PeriodReport[]>`
 *   - `legacyWeeklyReviews: WeeklyReview[]` (preserved verbatim — old shape is
 *     incompatible with the new Review, so we keep them in a side-archive for
 *     read-only display until the user re-authors. No auto-mapping.)
 *
 * See docs/superpowers/specs/2026-05-11-weekly-reflection-merge.md.
 */

import type { DailySuccessEntry, WeeklyReview } from '../../types/journal';
import type { Review, PeriodReport, ReflectionPeriod } from '../../types/reflection';

interface V0JournalState {
    dailySuccessJournal?: DailySuccessEntry[];
    weeklyReviews?: WeeklyReview[];
    reviewDrafts?: unknown[];
    [k: string]: unknown;
}

export interface V1JournalState {
    reviews: Record<ReflectionPeriod, Review[]>;
    reports: Record<ReflectionPeriod, PeriodReport[]>;
    legacyWeeklyReviews: WeeklyReview[];
    reviewDrafts: unknown[];
}

function emptyReviewBuckets(): Record<ReflectionPeriod, Review[]> {
    return { day: [], week: [], month: [], quarter: [], year: [] };
}

function emptyReportBuckets(): Record<ReflectionPeriod, PeriodReport[]> {
    return { day: [], week: [], month: [], quarter: [], year: [] };
}

function dailyEntryToReview(entry: DailySuccessEntry): Review {
    // Preserve successes verbatim — the old DailySuccessEntry used
    // domain-specific success categories ('work' | 'health' | …) that don't
    // match the new ValueTag set, but the in-store shim
    // (`journal-store.dailyEntryToReview`) keeps them as excess properties so
    // legacy UI can still read them back. Mirror that behaviour here;
    // otherwise migrated entries lose categories while freshly-saved ones keep
    // them — an asymmetry that surfaces only after the one-shot migration
    // runs in production.
    const review: Review & { moodNote?: string } = {
        id: entry.id,
        period: 'day',
        dateKey: entry.date.slice(0, 10), // entry.date is YYYY-MM-DD already
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
        successes: (entry.successes ?? []) as Review['successes'],
        gratitude: entry.gratitude ?? [],
        adventures: entry.adventures ?? [],
        excitements: [], // new field, defaulted empty
        affirmation: entry.affirmation || undefined,
        mood: entry.mood,
        energyLevel: entry.energyLevel,
        isDraft: entry.isDraft,
        aiGenerated: entry.aiGenerated,
        draftStatus: entry.draftStatus,
    };
    // moodNote is on DailySuccessEntry but not on Review; preserve it as an
    // excess property so the in-store `reviewToDailyEntry` shim can read it
    // back. Spec §8 requires the daily migration to be loss-less.
    if (entry.moodNote !== undefined) review.moodNote = entry.moodNote;
    return review;
}

export function migrateJournalV0ToV1(state: V0JournalState): V1JournalState {
    const dailyReviews = (state.dailySuccessJournal ?? []).map(dailyEntryToReview);

    return {
        reviews: { ...emptyReviewBuckets(), day: dailyReviews },
        reports: emptyReportBuckets(),
        legacyWeeklyReviews: state.weeklyReviews ?? [],
        reviewDrafts: state.reviewDrafts ?? [],
    };
}
