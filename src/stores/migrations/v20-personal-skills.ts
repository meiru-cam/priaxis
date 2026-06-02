/**
 * v20 — introduce personalSkills slice.
 *
 * Adds an empty `personalSkills` field for users who upgraded before
 * the personal skill registry was added. Legacy state.skills (RPG
 * magician/observer/systemBalancer tree) is preserved untouched —
 * see docs/superpowers/specs/2026-05-10-skills-foundation.md §8.
 */
export function migrateV19ToV20(state: { personalSkills?: { registry: unknown[]; legacyArchived?: boolean } }): void {
  if (!state) return;
  if (!state.personalSkills) {
    state.personalSkills = { registry: [], legacyArchived: false };
  }
}
