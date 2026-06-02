/**
 * One-shot localStorage key-namespace cutover (v24): renames the legacy
 * `earthOnline*` / `earth-online-*` / generic store keys to the unified
 * `priaxis:<store>` namespace. Runs in pre-hydration (before any store reads
 * localStorage) so zustand hydrates straight from the new keys.
 *
 * Guarded by a sentinel so it runs exactly once, ever — NOT per-key. A per-key
 * guard would resurrect data after a reset: data-export's reset removes the new
 * key, and the next load would copy the stale old key back. The sentinel makes
 * the shim inert after the first cutover, so resets stick and old keys never
 * return. Old keys are left in place as a rollback safety net.
 */
export const MIGRATION_FLAG = 'priaxis:ns-migrated';

// Legacy key -> new priaxis: key. Includes the pre-v23 backup blob so the
// safety snapshot survives the rename under its new name.
export const KEY_MAP: Record<string, string> = {
  'earthOnlineDataV3': 'priaxis:game',
  'earth-online-planner': 'priaxis:planner',
  'earth-online-kg': 'priaxis:kg',
  'earth-online-journal': 'priaxis:journal',
  'pomodoroState': 'priaxis:pomodoro',
  'uiSettings': 'priaxis:ui',
  'earthOnlineDataV3.backup-pre-v2': 'priaxis:game.backup-pre-v2',
};

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function runKeyNamespaceMigration(storage: StorageLike = window.localStorage): void {
  if (storage.getItem(MIGRATION_FLAG) !== null) return; // one-shot, ever
  for (const [oldKey, newKey] of Object.entries(KEY_MAP)) {
    const value = storage.getItem(oldKey);
    // Copy only when the old key holds data and the new key is still empty —
    // never clobber an existing new-namespace value.
    if (value !== null && storage.getItem(newKey) === null) {
      storage.setItem(newKey, value);
    }
  }
  storage.setItem(MIGRATION_FLAG, new Date().toISOString());
}
