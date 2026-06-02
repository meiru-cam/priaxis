/**
 * One-shot raw snapshot of the game-store blob taken BEFORE the destructive
 * v23 migration first overwrites it. Per v2.0b spec §5.1. Must run at app
 * entry, before any store import triggers zustand hydration.
 */
export const BACKUP_KEY = 'priaxis:game.backup-pre-v2';
export const LIVE_KEY = 'priaxis:game';

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function backupBeforeV2(storage: StorageLike = window.localStorage): void {
  if (storage.getItem(BACKUP_KEY) !== null) return; // one-shot
  const raw = storage.getItem(LIVE_KEY);
  if (raw === null) return; // fresh install
  let version = 0;
  try {
    const parsed = JSON.parse(raw);
    version = parsed?.version ?? parsed?.state?.version ?? 0;
  } catch {
    return; // unparseable — don't touch
  }
  if (version >= 23) return; // already migrated — keep any good backup
  storage.setItem(BACKUP_KEY, JSON.stringify({ raw, backedUpAt: new Date().toISOString() }));
}
