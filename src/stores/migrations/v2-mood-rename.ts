/**
 * v2 — Mood vocabulary rename.
 *
 * The day-mood scale was renamed 2026-05-21 from the original
 *   great | good | okay | low | bad   (a positive→negative scale)
 * to an all-positive vocabulary:
 *   amazing | cool | great | happy | pleased
 *
 * Mapping (old → new):
 *   great → amazing
 *   good  → cool
 *   okay  → great
 *   low   → happy
 *   bad   → pleased
 *
 * Note this is a PERMUTATION, not a 1:1 relabel — old `great` and new `great`
 * collide. The migration is therefore strictly version-gated (runs once on the
 * v1 → v2 bump) and treats every stored value as old-vocab. It must never run
 * twice, or already-migrated `great` entries would be re-mapped to `amazing`.
 *
 * Rewrites `mood` everywhere it is persisted in the journal store:
 *   - reviews.<period>[].mood              (day/week/month/quarter/year)
 *   - legacyWeeklyReviews[].mood
 *   - reviewDrafts[].mood
 *   - reviewDrafts[].aiOutput.mood
 *
 * `reports.day[].averageMood` is a number (1–5), not an enum value, so it is
 * left untouched. The game-store `JournalEntry.mood` field is dead (never
 * written) and is not part of this store, so it is also untouched.
 *
 * Pure function, no side effects. Tests in src/__tests__/migrations/v2.test.ts.
 */

import { LEGACY_MOOD_MAP } from '../../types/mood';

/** Map a single (possibly-old) mood value to the new vocabulary. */
function renameMood(value: unknown): unknown {
  if (typeof value === 'string' && value in LEGACY_MOOD_MAP) {
    return LEGACY_MOOD_MAP[value];
  }
  // Leave anything unrecognized (already-new, empty, or junk) as-is rather
  // than throwing — migrations must be total over real-world persisted data.
  return value;
}

/** Rewrite `.mood` on a record in place (returns a shallow copy). */
function renameRecordMood(record: unknown): unknown {
  if (!record || typeof record !== 'object') return record;
  const r = record as Record<string, unknown>;
  if (!('mood' in r)) return record;
  return { ...r, mood: renameMood(r.mood) };
}

function renameArrayMoods(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map(renameRecordMood);
}

/**
 * A review draft carries a top-level `.mood` (the user's value) AND a nested
 * `.aiOutput.mood` (the AI's suggestion). Rewrite both on a fresh copy so the
 * caller's object is never mutated.
 */
function renameDraftMood(draft: unknown): unknown {
  if (!draft || typeof draft !== 'object') return draft;
  const next = { ...(draft as Record<string, unknown>) };
  if ('mood' in next) next.mood = renameMood(next.mood);
  if ('aiOutput' in next) next.aiOutput = renameRecordMood(next.aiOutput);
  return next;
}

export function migrateJournalV1ToV2(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object') {
    return {};
  }
  const next: Record<string, unknown> = { ...(input as Record<string, unknown>) };

  // reviews: Record<period, Review[]>
  if (next.reviews && typeof next.reviews === 'object') {
    const reviews = next.reviews as Record<string, unknown>;
    const remapped: Record<string, unknown> = { ...reviews };
    for (const period of Object.keys(reviews)) {
      remapped[period] = renameArrayMoods(reviews[period]);
    }
    next.reviews = remapped;
  }

  // legacyWeeklyReviews: WeeklyReview[]
  next.legacyWeeklyReviews = renameArrayMoods(next.legacyWeeklyReviews);

  // reviewDrafts: Array<DailyReviewDraft | WeeklyReviewDraft>
  if (Array.isArray(next.reviewDrafts)) {
    next.reviewDrafts = next.reviewDrafts.map(renameDraftMood);
  }

  return next;
}
