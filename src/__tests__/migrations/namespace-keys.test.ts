import { describe, it, expect, beforeEach } from 'vitest';
import { runKeyNamespaceMigration, KEY_MAP, MIGRATION_FLAG } from '../../stores/migrations/namespace-keys';

function memStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    _m: m,
  };
}

describe('runKeyNamespaceMigration', () => {
  let s: ReturnType<typeof memStorage>;
  beforeEach(() => { s = memStorage(); });

  it('copies each legacy key to its priaxis: counterpart', () => {
    for (const oldKey of Object.keys(KEY_MAP)) s.setItem(oldKey, `val:${oldKey}`);
    runKeyNamespaceMigration(s as never);
    for (const [oldKey, newKey] of Object.entries(KEY_MAP)) {
      expect(s.getItem(newKey)).toBe(`val:${oldKey}`);
    }
  });

  it('leaves the old keys in place (copy, not move)', () => {
    s.setItem('earthOnlineDataV3', 'game-blob');
    runKeyNamespaceMigration(s as never);
    expect(s.getItem('earthOnlineDataV3')).toBe('game-blob');
    expect(s.getItem('priaxis:game')).toBe('game-blob');
  });

  it('sets the one-shot sentinel flag', () => {
    runKeyNamespaceMigration(s as never);
    expect(s.getItem(MIGRATION_FLAG)).not.toBeNull();
  });

  it('is one-shot — does not re-copy after the flag is set (reset stays reset)', () => {
    s.setItem('earthOnlineDataV3', 'original');
    runKeyNamespaceMigration(s as never);
    // Simulate a reset that clears the live key.
    s.removeItem('priaxis:game');
    runKeyNamespaceMigration(s as never);
    expect(s.getItem('priaxis:game')).toBeNull(); // not resurrected
  });

  it('never clobbers an existing new-namespace value', () => {
    s.setItem('earthOnlineDataV3', 'old');
    s.setItem('priaxis:game', 'already-here');
    runKeyNamespaceMigration(s as never);
    expect(s.getItem('priaxis:game')).toBe('already-here');
  });

  it('is a no-op on a fresh install (no legacy keys)', () => {
    runKeyNamespaceMigration(s as never);
    expect(s.getItem('priaxis:game')).toBeNull();
    expect(s.getItem(MIGRATION_FLAG)).not.toBeNull(); // still marks done
  });
});
