import { describe, it, expect } from 'vitest';
import { buildFullBackup, extractAuxStores, getBackupFileName } from '../services/data-export';
import type { AppState } from '../types/app-state';

const minimalGame = {
  entities: { tasks: [], quests: [], seasons: [], categories: [] },
} as unknown as AppState;

const journal = {
  reviews: { day: [{ id: 'r1' }], week: [] } as Record<string, unknown[]>,
  legacyWeeklyReviews: [{ id: 'w1' }] as unknown[],
};

const kg = {
  nodes: [{ id: 'n1' }] as unknown[],
  edges: [{ id: 'e1', source: 'n1', target: 'n1' }] as unknown[],
  lastSynthesis: '2026-05-26',
};

describe('full backup round-trip', () => {
  it('uses Priaxis naming for downloaded backup files', () => {
    expect(getBackupFileName(new Date('2026-06-04T12:00:00Z'))).toBe('priaxis-backup-2026-06-04.json');
  });

  it('nests journal + kg alongside the game AppState (top-level kept for back-compat)', () => {
    const b = buildFullBackup(minimalGame, journal, kg);
    expect(b.entities).toBeDefined(); // game data stays at top level
    expect(b.journal).toEqual(journal);
    expect(b.kg).toEqual(kg);
  });

  it('extractAuxStores recovers journal + kg from a full backup', () => {
    const b = buildFullBackup(minimalGame, journal, kg);
    const aux = extractAuxStores(b);
    expect(aux.journal).toEqual(journal);
    expect(aux.kg).toEqual(kg);
  });

  it('returns {} for a game-only (legacy) backup so import stays backward-compatible', () => {
    const aux = extractAuxStores(minimalGame);
    expect(aux.journal).toBeUndefined();
    expect(aux.kg).toBeUndefined();
  });

  it('ignores malformed sidecars rather than restoring garbage', () => {
    const aux = extractAuxStores({
      ...minimalGame,
      journal: { foo: 1 },
      kg: { nodes: 'not-an-array' },
    } as never);
    expect(aux.journal).toBeUndefined();
    expect(aux.kg).toBeUndefined();
  });

  it('tolerates null/undefined input', () => {
    expect(extractAuxStores(null)).toEqual({});
    expect(extractAuxStores(undefined)).toEqual({});
  });
});
