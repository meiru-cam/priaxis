import { describe, it, expect } from 'vitest';
import { migrateGameState } from '../../stores/migrate-game-state';

describe('v17 migration — seed Season.values from category', () => {
  it('seeds values = [category] for active seasons', () => {
    const v16Blob = {
      activeSeasons: [
        { id: 's1', name: 'A', category: 'career', chapters: [] },
        { id: 's2', name: 'B', category: 'connect', chapters: [] },
      ],
      seasonHistory: [],
      currentSeason: null,
    };
    const result = migrateGameState(v16Blob, 16) as any;
    expect(result.entities.seasons[0].values).toEqual(['career']);
    expect(result.entities.seasons[1].values).toEqual(['connect']);
  });

  it('seeds values for seasonHistory', () => {
    const v16Blob = {
      activeSeasons: [],
      seasonHistory: [{ id: 's3', name: 'Old', category: 'finance', chapters: [] }],
      currentSeason: null,
    };
    const result = migrateGameState(v16Blob, 16) as any;
    expect(result.archive.seasons[0].values).toEqual(['finance']);
  });

  // NOTE: the v17 `currentSeason` seeding case was removed at v23a — `currentSeason`
  // is stripped from the persisted shape, so it is no longer observable post-migration.
  // The activeSeasons/seasonHistory cases above cover the seeding behavior.

  it('is idempotent — pre-set values are not overwritten', () => {
    const v17Blob = {
      activeSeasons: [
        { id: 's1', name: 'Multi', category: 'career', values: ['career', 'connect'], chapters: [] },
      ],
      seasonHistory: [],
      currentSeason: null,
    };
    const result = migrateGameState(v17Blob, 16) as any;
    expect(result.entities.seasons[0].values).toEqual(['career', 'connect']);
  });

  it('handles missing category — defaults to empty array', () => {
    const v16Blob = {
      activeSeasons: [{ id: 's1', name: 'NoCat', chapters: [] }],
      seasonHistory: [],
      currentSeason: null,
    };
    const result = migrateGameState(v16Blob, 16) as any;
    expect(result.entities.seasons[0].values).toEqual([]);
  });
});
