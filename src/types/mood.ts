/**
 * Mood — the 5-level day-mood scale used by daily-success entries, day/week
 * reviews, and (legacy) weekly reviews.
 *
 * Renamed 2026-05-21 from the original `great | good | okay | low | bad`
 * vocabulary. That set read as a positive→negative scale (and rendered "Low"
 * / "Bad" pills in the Reflection week view) even though the daily-success
 * UI had already moved to all-positive emojis. The new vocabulary is
 * all-positive and ordinal: `amazing` is the top level, `pleased` the lowest.
 *
 * Persisted data is migrated by journal-store v2 (see
 * src/stores/migrations/v2-mood-rename.ts). The game-store `JournalEntry.mood`
 * field is intentionally NOT migrated — it's dead (never written).
 */

/** Ordered best → lowest. Index 0 is the top of the scale. */
export const MOOD_VALUES = ['amazing', 'cool', 'great', 'happy', 'pleased'] as const;
export type Mood = (typeof MOOD_VALUES)[number];

/** Ordinal rank, 5 = best. Used for averaging in week aggregates / day reports. */
export const MOOD_RANK: Record<Mood, number> = {
  amazing: 5,
  cool: 4,
  great: 3,
  happy: 2,
  pleased: 1,
};

/** Default mood when none is set (mirrors the old `good` default). */
export const DEFAULT_MOOD: Mood = 'cool';

/**
 * Pre-2026-05-21 vocabulary → new vocabulary. ONLY for the one-shot data
 * migration — never use at runtime.
 *
 * `great` is deliberately ambiguous across the two vocabularies (old `great`
 * → `amazing`; new `great` is the middle level and must stay `great`). This
 * map therefore must only ever touch known-old data, gated by the journal
 * store version bump (v1 → v2). Applying it to already-migrated data would
 * corrupt every `great` entry.
 */
export const LEGACY_MOOD_MAP: Record<string, Mood> = {
  great: 'amazing',
  good: 'cool',
  okay: 'great',
  low: 'happy',
  bad: 'pleased',
};

/** Runtime validator: true iff `v` is a current Mood value. */
export function isMood(v: unknown): v is Mood {
  return typeof v === 'string' && (MOOD_VALUES as readonly string[]).includes(v);
}
