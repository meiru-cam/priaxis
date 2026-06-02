import { describe, it, expect, beforeEach } from 'vitest';
import { backupBeforeV2, BACKUP_KEY, LIVE_KEY } from '../../stores/migrations/backup-pre-v23';

function memStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    _m: m,
  };
}

describe('backupBeforeV2', () => {
  let s: ReturnType<typeof memStorage>;
  beforeEach(() => { s = memStorage(); });

  it('snapshots a pre-v23 blob once', () => {
    const raw = JSON.stringify({ state: { customTasks: [] }, version: 22 });
    s.setItem(LIVE_KEY, raw);
    backupBeforeV2(s as never);
    const backup = JSON.parse(s.getItem(BACKUP_KEY)!);
    expect(backup.raw).toBe(raw);
    expect(typeof backup.backedUpAt).toBe('string');
  });

  it('is one-shot — does not overwrite an existing backup', () => {
    s.setItem(LIVE_KEY, JSON.stringify({ version: 22 }));
    backupBeforeV2(s as never);
    const first = s.getItem(BACKUP_KEY);
    s.setItem(LIVE_KEY, JSON.stringify({ version: 22, changed: true }));
    backupBeforeV2(s as never);
    expect(s.getItem(BACKUP_KEY)).toBe(first);
  });

  it('does not back up a fresh install (no blob)', () => {
    backupBeforeV2(s as never);
    expect(s.getItem(BACKUP_KEY)).toBeNull();
  });

  it('does not back up an already-v23+ blob', () => {
    s.setItem(LIVE_KEY, JSON.stringify({ state: {}, version: 23 }));
    backupBeforeV2(s as never);
    expect(s.getItem(BACKUP_KEY)).toBeNull();
  });
});
