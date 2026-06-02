import { describe, it, expect } from 'vitest';
import { migrateGameState } from '../../stores/migrate-game-state';

describe("v18 migration — rename 'explore' → 'curiosity', add 'adventure'", () => {
  it("renames category 'explore' → 'curiosity' on active seasons", () => {
    const v17Blob = {
      activeSeasons: [
        { id: 's1', name: 'A', category: 'explore', values: ['explore'], chapters: [] },
      ],
      seasonHistory: [],
      currentSeason: null,
      categories: [],
    };
    const result = migrateGameState(v17Blob, 17) as any;
    expect(result.entities.seasons[0].category).toBe('curiosity');
    expect(result.entities.seasons[0].values).toEqual(['curiosity']);
  });

  it("renames 'explore' inside multi-value arrays without affecting other values", () => {
    const v17Blob = {
      activeSeasons: [
        { id: 's1', name: 'Multi', category: 'explore', values: ['explore', 'connect'], chapters: [] },
      ],
      seasonHistory: [],
      currentSeason: null,
      categories: [],
    };
    const result = migrateGameState(v17Blob, 17) as any;
    expect(result.entities.seasons[0].values).toEqual(['curiosity', 'connect']);
  });

  it('renames seasonHistory', () => {
    // currentSeason assertions removed at v23a — currentSeason is stripped from
    // the persisted shape, so its rename is no longer observable post-migration.
    const v17Blob = {
      activeSeasons: [],
      seasonHistory: [{ id: 's2', name: 'Old', category: 'explore', values: ['explore'], chapters: [] }],
      categories: [],
    };
    const result = migrateGameState(v17Blob, 17) as any;
    expect(result.archive.seasons[0].category).toBe('curiosity');
    expect(result.archive.seasons[0].values).toEqual(['curiosity']);
  });

  it("renames categories array entry 'explore' → 'curiosity'", () => {
    const v17Blob = {
      activeSeasons: [],
      seasonHistory: [],
      currentSeason: null,
      categories: [
        { id: 'career', name: '🚀 Career', nameEn: 'Career', icon: '🚀', color: '' },
        { id: 'explore', name: '🔭 Explore', nameEn: 'Explore', icon: '🔭', color: '' },
      ],
    };
    const result = migrateGameState(v17Blob, 17) as any;
    const cats = result.entities.categories as Array<{ id: string }>;
    expect(cats.find((c) => c.id === 'explore')).toBeUndefined();
    const curiosity = cats.find((c) => c.id === 'curiosity');
    expect(curiosity).toBeDefined();
    expect((curiosity as any).nameEn).toBe('Curiosity');
  });

  it("appends 'adventure' to categories array if not present", () => {
    const v17Blob = {
      activeSeasons: [],
      seasonHistory: [],
      currentSeason: null,
      categories: [
        { id: 'career', name: '🚀 Career', nameEn: 'Career', icon: '🚀', color: '' },
        { id: 'explore', name: '🔭 Explore', nameEn: 'Explore', icon: '🔭', color: '' },
      ],
    };
    const result = migrateGameState(v17Blob, 17) as any;
    const cats = result.entities.categories as Array<{ id: string }>;
    expect(cats.find((c) => c.id === 'adventure')).toBeDefined();
  });

  it("does not duplicate 'adventure' if already present", () => {
    const v17Blob = {
      activeSeasons: [],
      seasonHistory: [],
      currentSeason: null,
      categories: [
        { id: 'career', name: '🚀 Career', nameEn: 'Career', icon: '🚀', color: '' },
        { id: 'adventure', name: '🗺️ Adventure', nameEn: 'Adventure', icon: '🗺️', color: '' },
      ],
    };
    const result = migrateGameState(v17Blob, 17) as any;
    const cats = result.entities.categories as Array<{ id: string }>;
    const adventureCount = cats.filter((c) => c.id === 'adventure').length;
    expect(adventureCount).toBe(1);
  });

  it("is idempotent — running v18 against version 18 data is a no-op", () => {
    const v18Blob = {
      activeSeasons: [
        { id: 's1', name: 'Already migrated', category: 'curiosity', values: ['curiosity'], chapters: [] },
      ],
      seasonHistory: [],
      currentSeason: null,
      categories: [
        { id: 'curiosity', name: '🔭 Curiosity', nameEn: 'Curiosity', icon: '🔭', color: '' },
        { id: 'adventure', name: '🗺️ Adventure', nameEn: 'Adventure', icon: '🗺️', color: '' },
      ],
    };
    const result = migrateGameState(v18Blob, 18) as any;
    expect(result.entities.seasons[0].values).toEqual(['curiosity']);
    const cats = result.entities.categories as Array<{ id: string }>;
    expect(cats.filter((c) => c.id === 'adventure').length).toBe(1);
    expect(cats.filter((c) => c.id === 'curiosity').length).toBe(1);
  });
});
