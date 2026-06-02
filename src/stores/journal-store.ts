/**
 * Journal Store
 * Daily success journal + Reflection (period-keyed reviews + reports) state.
 *
 * As of v1 (2026-05-11) the persisted shape is period-keyed:
 *   reviews:  Record<ReflectionPeriod, Review[]>
 *   reports:  Record<ReflectionPeriod, PeriodReport[]>
 *   legacyWeeklyReviews: WeeklyReview[] — preserved verbatim from v0 so the
 *     bridge wire-compat key `weeklyReviews` keeps publishing existing data.
 *     The Weekly feature was removed in T17; nothing in-app reads or writes
 *     this array anymore, but the migration still hydrates it from v0 data.
 *
 * The legacy DailySuccessEntry surface (addDailyEntry, getDailyEntryByDate,
 * etc.) is retained as a thin shim so the Daily feature (DailySuccessModal,
 * JournalCardGrid) keeps working without rewriting it onto the Review shape.
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { WeeklyReview, DailySuccessEntry } from '../types/journal';
import type { DailyReviewDraft, WeeklyReviewDraft } from '../types/review-draft';
import type { Review, PeriodReport, ReflectionPeriod } from '../types/reflection';
import { createStorageAdapter } from '../lib/storage';
import { DEFAULT_MOOD } from '../types/mood';
import { toDateKey } from './helpers/date-utils';
import { migrateJournalV0ToV1 } from './migrations/v1-journal-reflection-merge';
import { migrateJournalV1ToV2 } from './migrations/v2-mood-rename';
import { emitEntityEvent } from '../lib/telemetry/emit';

// ==================== Store State ====================

interface JournalState {
    reviews: Record<ReflectionPeriod, Review[]>;
    reports: Record<ReflectionPeriod, PeriodReport[]>;
    legacyWeeklyReviews: WeeklyReview[];
    reviewDrafts: Array<DailyReviewDraft | WeeklyReviewDraft>;
}

interface JournalActions {
    // Daily Success Journal (legacy shape — store as Review under reviews.day)
    addDailyEntry: (entry: DailySuccessEntry) => void;
    updateDailyEntry: (id: string, updates: Partial<DailySuccessEntry>) => void;
    deleteDailyEntry: (id: string) => void;
    getDailyEntryByDate: (date: string) => DailySuccessEntry | undefined;
    getTodayEntry: () => DailySuccessEntry | undefined;

    // Review Drafts
    addReviewDraft: (draft: DailyReviewDraft | WeeklyReviewDraft) => void;
    getDraftByDate: (date: string, type: 'daily' | 'weekly') => DailyReviewDraft | WeeklyReviewDraft | undefined;
    dismissDraft: (id: string) => void;
    saveDraftAsEntry: (id: string, userEdits: Record<string, unknown>) => void;
    getReviewDrafts: () => Array<DailyReviewDraft | WeeklyReviewDraft>;

    // Period reviews (week/month/quarter/year)
    saveReview: (review: Review) => void;

    // Data management
    exportJournalData: () => string;
    resetJournalData: () => void;
}

const emptyReviewBuckets = (): Record<ReflectionPeriod, Review[]> => ({
    day: [], week: [], month: [], quarter: [], year: [],
});

const emptyReportBuckets = (): Record<ReflectionPeriod, PeriodReport[]> => ({
    day: [], week: [], month: [], quarter: [], year: [],
});

const initialState: JournalState = {
    reviews: emptyReviewBuckets(),
    reports: emptyReportBuckets(),
    legacyWeeklyReviews: [],
    reviewDrafts: [],
};

// ==================== Legacy <→ Review shape mapping ====================

/**
 * Map a DailySuccessEntry (old shape) into a Review (new shape) while
 * preserving extra legacy fields (moodNote, the old success categories) as
 * excess properties. TypeScript only sees the Review surface, but the runtime
 * object retains the extra fields so legacy UI can read them back via
 * `reviewToDailyEntry`.
 */
function dailyEntryToReview(entry: DailySuccessEntry): Review {
    const dateKey = entry.date.split('T')[0];
    const review: Review & { moodNote?: string } = {
        id: entry.id,
        period: 'day',
        dateKey,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
        // Carry successes through verbatim — extra category fields are kept
        // on the runtime object even though they don't match ValueTag.
        successes: entry.successes as Review['successes'],
        gratitude: entry.gratitude ?? [],
        adventures: entry.adventures ?? [],
        excitements: entry.excitements ?? [],
        affirmation: entry.affirmation || undefined,
        mood: entry.mood,
        energyLevel: entry.energyLevel,
        isDraft: entry.isDraft,
        aiGenerated: entry.aiGenerated,
        draftStatus: entry.draftStatus,
    };
    if (entry.moodNote !== undefined) review.moodNote = entry.moodNote;
    return review;
}

/**
 * Re-synthesize a DailySuccessEntry view from a Review. Used by getters that
 * legacy callers still rely on, and by the bridge sync to project the v1
 * `reviews.day` array back onto the legacy `dailySuccessJournal` wire shape
 * (the bridge filters on `.date`, not `.dateKey`).
 */
export function reviewToDailyEntry(r: Review): DailySuccessEntry {
    const extra = r as Review & { moodNote?: string };
    return {
        id: r.id,
        date: r.dateKey,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        successes: r.successes as DailySuccessEntry['successes'],
        gratitude: r.gratitude,
        adventures: r.adventures,
        excitements: r.excitements,
        affirmation: r.affirmation ?? '',
        mood: r.mood ?? DEFAULT_MOOD,
        moodNote: extra.moodNote,
        energyLevel: r.energyLevel ?? 'medium',
        isDraft: r.isDraft,
        aiGenerated: r.aiGenerated,
        draftStatus: r.draftStatus,
    };
}

// ==================== Store Implementation ====================

export const useJournalStore = create<JournalState & JournalActions>()(
    persist(
        (set, get) => ({
            ...initialState,

            // ========== Daily Success Journal (stored as Review under reviews.day) ==========

            addDailyEntry: (entry) => {
                const review = dailyEntryToReview(entry);
                set((state) => ({
                    reviews: { ...state.reviews, day: [review, ...state.reviews.day] },
                }));
                // Only emit for plain user reviews; AI-draft saves are handled
                // by saveDraftAsEntry (which calls addDailyEntry after deriving
                // verdict — emitting here too would produce a duplicate event).
                if (!entry.aiGenerated) {
                    emitEntityEvent('user', { type: 'review', id: entry.id, name: `daily review ${entry.date}` }, 'written', {
                        provenance: { source: 'review', aiSuggested: false },
                    });
                }
            },

            updateDailyEntry: (id, updates) => {
                set((state) => ({
                    reviews: {
                        ...state.reviews,
                        day: state.reviews.day.map((r) => {
                            if (r.id !== id) return r;
                            // Merge legacy-shaped updates into the existing Review.
                            // Re-derive Review fields from the merged daily shape.
                            const merged: DailySuccessEntry = {
                                ...reviewToDailyEntry(r),
                                ...updates,
                                updatedAt: new Date().toISOString(),
                            };
                            return dailyEntryToReview(merged);
                        }),
                    },
                }));
            },

            deleteDailyEntry: (id) => {
                set((state) => ({
                    reviews: {
                        ...state.reviews,
                        day: state.reviews.day.filter((r) => r.id !== id),
                    },
                }));
            },

            getDailyEntryByDate: (date) => {
                const dateStr = date.split('T')[0];
                const r = get().reviews.day.find((r) => r.dateKey.split('T')[0] === dateStr);
                return r ? reviewToDailyEntry(r) : undefined;
            },

            getTodayEntry: () => {
                const today = toDateKey(new Date());
                const r = get().reviews.day.find((r) => r.dateKey.split('T')[0] === today);
                return r ? reviewToDailyEntry(r) : undefined;
            },

            // ========== Review Drafts ==========

            addReviewDraft: (draft) => {
                set((state) => {
                    // Dedupe same-kind drafts by their natural key: (type, date).
                    // Matches the bridge's own dedupe (findIndex type===type && date===date).
                    const existing = state.reviewDrafts.findIndex(
                        (d) => d.type === draft.type && d.date === draft.date,
                    );
                    const drafts = [...state.reviewDrafts];
                    if (existing >= 0) drafts[existing] = draft;
                    else drafts.unshift(draft);
                    return { reviewDrafts: drafts };
                });
            },

            getDraftByDate: (date, type) =>
                get().reviewDrafts.find((d) => d.type === type && d.date === date),

            dismissDraft: (id) => {
                set((state) => ({
                    reviewDrafts: state.reviewDrafts.map(d =>
                        d.id === id ? { ...d, draftStatus: 'reviewed' as const } : d
                    ),
                }));
            },

            saveDraftAsEntry: (id, userEdits) => {
                const draft = get().reviewDrafts.find(d => d.id === id);
                if (!draft) return;

                set((state) => ({
                    reviewDrafts: state.reviewDrafts.map(d =>
                        d.id === id ? { ...d, draftStatus: 'saved' as const, isDraft: false } : d
                    ),
                }));

                // Weekly drafts have no save-to-entry path (the legacy weekly
                // review surface was removed in T17); they only mark saved above.
                if (draft.type === 'weekly') return;

                const entry = { ...draft, ...userEdits, isDraft: false, draftStatus: 'saved' as const, updatedAt: new Date().toISOString() };
                const existing = get().getDailyEntryByDate(draft.date);
                if (existing) {
                    get().updateDailyEntry(existing.id, entry);
                } else {
                    get().addDailyEntry(entry as unknown as DailySuccessEntry);
                }

                // Emit review.written with AI verdict. Compare user's saved
                // successes+mood against the AI's original output to derive verdict.
                const aiOut = draft.aiOutput;
                const aiSuccesses = ('successes' in aiOut ? aiOut.successes : []) as Array<{ content: string }>;
                const userSuccesses = (userEdits.successes as Array<{ content: string }> | undefined) ?? [];
                const aiSuccessTexts = aiSuccesses.map((s) => s.content).join('\0');
                const userSuccessTexts = userSuccesses.map((s) => s.content).join('\0');
                const contentChanged =
                    aiSuccessTexts !== userSuccessTexts ||
                    aiOut.mood !== (userEdits.mood as string | undefined);
                const verdict = contentChanged ? 'edited' : 'accepted';

                emitEntityEvent('user', { type: 'review', id: draft.id, name: `daily review ${draft.date}` }, 'written', {
                    provenance: { source: 'review', aiSuggested: true, verdict },
                });
            },

            getReviewDrafts: () => get().reviewDrafts,

            saveReview: (review) => {
                set((state) => {
                    const others = state.reviews[review.period].filter((r) => r.dateKey !== review.dateKey);
                    return { ...state, reviews: { ...state.reviews, [review.period]: [review, ...others] } };
                });
                const name = `${review.period} review ${review.dateKey}`;
                emitEntityEvent('user', { type: 'review', id: review.id, name }, 'written', {
                    provenance: { source: 'review', aiSuggested: false },
                });
            },

            // ========== Data Management ==========

            exportJournalData: () => {
                const { reviews, reports, legacyWeeklyReviews } = get();
                return JSON.stringify({ reviews, reports, legacyWeeklyReviews }, null, 2);
            },

            resetJournalData: () => {
                set(initialState);
            },
        }),
        {
            name: 'priaxis:journal',
            version: 2,
            storage: createJSONStorage(() => createStorageAdapter()),
            migrate: (persisted, fromVersion) => {
                let state = persisted as Record<string, unknown>;
                if (fromVersion < 1) {
                    state = migrateJournalV0ToV1(
                        (state ?? {}) as Parameters<typeof migrateJournalV0ToV1>[0]
                    ) as unknown as Record<string, unknown>;
                }
                if (fromVersion < 2) {
                    // v1 → v2: rename the mood vocabulary on every persisted record
                    // (great/good/okay/low/bad → amazing/cool/great/happy/pleased).
                    state = migrateJournalV1ToV2(state);
                }
                return state as unknown as JournalState & JournalActions;
            },
            partialize: (state) => ({
                reviews: state.reviews,
                reports: state.reports,
                legacyWeeklyReviews: state.legacyWeeklyReviews,
                reviewDrafts: state.reviewDrafts,
            }),
        }
    )
);

export default useJournalStore;
