import { describe, it, expect } from 'vitest';
import { migrateGameState } from '../../stores/migrate-game-state';

describe('migrate v19 → v20: personal skills', () => {
  // migrateGameState now runs the full chain through v24 (v23b nested reshape),
  // so personalSkills lands under profile.skills. The v19→v20 behavior under test
  // (seed empty / preserve existing) is unchanged; only the read path moved.
  it('adds an empty personalSkills field when missing', () => {
    const old = { customTasks: [], mainQuests: [], activeSeasons: [] };
    const result = migrateGameState(old, 19) as { profile?: { skills?: { registry: unknown[]; legacyArchived?: boolean } } };
    expect(result.profile?.skills).toEqual({ registry: [], legacyArchived: false });
  });

  it('preserves existing personalSkills when present', () => {
    const existing = {
      personalSkills: {
        registry: [{ name: 'Foo', totalXP: 10, createdAt: '2026-01-01T00:00:00Z' }],
        legacyArchived: true,
      },
    };
    const result = migrateGameState(existing, 19) as { profile: { skills: { registry: unknown[]; legacyArchived: boolean } } };
    expect(result.profile.skills.registry).toHaveLength(1);
    expect(result.profile.skills.legacyArchived).toBe(true);
  });

  // The "leaves legacy state.skills (RPG tree) untouched" case was removed at v23a:
  // the 6-tree `skills` field is stripped from the persisted shape, so it is no
  // longer present post-migration. The v19→v20 personalSkills behavior is covered above.
});
