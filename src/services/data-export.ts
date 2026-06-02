/**
 * Data Export/Import Service
 * Handles backup and restore of game data
 */

import type { AppState } from '../types/app-state';
import { useUIStore } from '../stores/ui-store';
import { deriveSkillXPMap } from '../lib/skills/derive-skill-xp';
import { migrateGameState } from '../stores/migrate-game-state';

const STORAGE_KEY = 'priaxis:game';
const BACKUP_FILE_PREFIX = 'priaxis-backup';

/**
 * Reflection journals (useJournalStore) and the Knowledge Graph (useKGStore)
 * live in separate Zustand stores, so the game `AppState` alone is NOT a full
 * backup. A FullBackup is the game AppState (kept at top level so older
 * AppState-only importers still work) plus optional `journal` and `kg`
 * sidecars. Typed loosely on purpose — these are JSON pass-throughs restored
 * verbatim into their stores; the stores own the real shapes.
 */
export interface JournalBackup {
  reviews: Record<string, unknown[]>;
  legacyWeeklyReviews: unknown[];
}
export interface KGBackup {
  nodes: unknown[];
  edges: unknown[];
  lastSynthesis?: unknown;
}
export type FullBackup = AppState & {
  journal?: JournalBackup;
  kg?: KGBackup;
};

/**
 * Merge the game AppState with the journal + KG sidecars into one backup blob.
 * Pure — the modal passes live store snapshots; this just assembles the shape
 * that {@link exportGameData} serialises and {@link extractAuxStores} reverses.
 */
export function buildFullBackup(game: AppState, journal: JournalBackup, kg: KGBackup): FullBackup {
  return { ...game, journal, kg };
}

/**
 * Pull the journal/KG sidecars back out of an imported backup, if present.
 * Older (AppState-only) backups simply yield `{}`, so import stays
 * backward-compatible — the game data still restores via loadFromJSON.
 */
export function extractAuxStores(backup: Partial<FullBackup> | null | undefined): {
  journal?: JournalBackup;
  kg?: KGBackup;
} {
  const out: { journal?: JournalBackup; kg?: KGBackup } = {};
  if (backup && typeof backup === 'object') {
    const j = (backup as FullBackup).journal;
    if (j && typeof j === 'object' && Array.isArray(j.legacyWeeklyReviews)) out.journal = j;
    const k = (backup as FullBackup).kg;
    if (k && typeof k === 'object' && Array.isArray(k.nodes) && Array.isArray(k.edges)) out.kg = k;
  }
  return out;
}

/**
 * Export game data to JSON file
 */
export function exportGameData(data: AppState | FullBackup): void {
  const dataStr = JSON.stringify(data, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);

  const link = document.createElement('a');
  link.href = url;
  link.download = getBackupFileName();
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getBackupFileName(date = new Date()): string {
  return `${BACKUP_FILE_PREFIX}-${date.toISOString().split('T')[0]}.json`;
}

/**
 * Copy game data to clipboard
 */
export async function copyDataToClipboard(data: AppState | FullBackup): Promise<boolean> {
  const dataStr = JSON.stringify(data, null, 2);

  try {
    await navigator.clipboard.writeText(dataStr);
    return true;
  } catch (err) {
    console.error('Copy failed:', err);
    return false;
  }
}

/**
 * Reshape an imported blob to the current nested AppState shape.
 *
 * Pre-v24 backups are a flat blob (`customTasks`/`mainQuests`/`habits`/…). The
 * import path feeds straight into `loadFromJSON` → `normalizeStoreData`, which
 * only reads nested clusters — so without reshaping, restoring an old backup
 * silently imports nothing. Run such blobs through the migration chain first.
 * Returns `recognized: false` for anything that is neither nested nor a
 * recognizable legacy export, so the caller can reject rather than import empty.
 */
export function reshapeImportedData(raw: unknown): { data: Partial<AppState>; recognized: boolean } {
  if (!raw || typeof raw !== 'object') return { data: {}, recognized: false };
  const obj = raw as Record<string, unknown>;

  // Already nested (v24+).
  if (obj.entities && typeof obj.entities === 'object') {
    return { data: obj as Partial<AppState>, recognized: true };
  }

  // Legacy flat export → reshape via the migration chain.
  const legacyMarkers = ['customTasks', 'mainQuests', 'habits', 'activeSeasons', 'rewardPool'];
  if (!legacyMarkers.some((k) => k in obj)) {
    return { data: {}, recognized: false };
  }
  const version = typeof obj.version === 'number' ? obj.version : 0;
  try {
    return { data: migrateGameState(obj, version) as unknown as Partial<AppState>, recognized: true };
  } catch {
    return { data: {}, recognized: false };
  }
}

/**
 * Validate imported data structure
 * Returns validation result with errors if any
 */
export function validateImportData(data: unknown): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  const isZh = (useUIStore.getState().language || 'en') === 'zh';

  if (!data || typeof data !== 'object') {
    errors.push(isZh ? '无效的数据格式：不是有效的 JSON 对象' : 'Invalid data format: not a valid JSON object');
    return { valid: false, errors, warnings };
  }

  const obj = data as Record<string, unknown>;
  const entities = (obj.entities ?? {}) as Record<string, unknown>;

  // Check required clusters (v23b nested shape).
  const requiredFields = ['entities'];
  for (const field of requiredFields) {
    if (!(field in obj)) {
      warnings.push(isZh ? `缺少字段: ${field}，将使用默认值` : `Missing field: ${field}, will use defaults`);
    }
  }

  // Check array fields under entities.
  const entityArrayFields = ['tasks', 'quests', 'seasons', 'categories'];
  for (const field of entityArrayFields) {
    if (field in entities && !Array.isArray(entities[field])) {
      errors.push(isZh ? `字段 entities.${field} 应该是数组类型` : `Field entities.${field} should be an array`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Import game data from file
 * Returns a promise that resolves with the imported data or rejects with error
 */
export function importFromFile(): Promise<{
  data: Partial<AppState>;
  validation: ReturnType<typeof validateImportData>;
}> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';

    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) {
        reject(new Error('没有选择文件'));
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const importedData = JSON.parse(event.target?.result as string);
          // Reshape legacy/flat backups to nested AppState before validating, so
          // restoring a pre-v24 backup doesn't silently import nothing.
          const { data: reshaped, recognized } = reshapeImportedData(importedData);
          const isZh = (useUIStore.getState().language || 'en') === 'zh';
          const validation = recognized
            ? validateImportData(reshaped)
            : {
                valid: false,
                errors: [isZh ? '无法识别的备份文件：缺少游戏数据' : 'Unrecognized backup file: no game data found'],
                warnings: [],
              };

          resolve({
            data: reshaped,
            validation,
          });
        } catch {
          reject(new Error('文件格式错误：不是有效的 JSON'));
        }
      };

      reader.onerror = () => {
        reject(new Error('读取文件失败'));
      };

      reader.readAsText(file);
    };

    // Handle cancel
    input.addEventListener('cancel', () => {
      reject(new Error('已取消'));
    });

    input.click();
  });
}

/**
 * Get data statistics for display
 */
export function getDataStats(data: AppState): {
  tasks: number;
  archivedTasks: number;
  quests: number;
  seasons: number;
  habits: number;
  events: number;
  totalXP: number;
} {
  const events = data.execution?.events ?? [];
  return {
    tasks: data.entities?.tasks?.length || 0,
    archivedTasks: data.archive?.tasks?.length || 0,
    quests: data.entities?.quests?.length || 0,
    seasons: data.entities?.seasons?.length || 0,
    habits: data.recurring?.habits?.length || 0,
    events: events.length || 0,
    totalXP: Array.from(deriveSkillXPMap(events).values()).reduce((sum, xp) => sum + xp, 0),
  };
}

/**
 * Clear all data from localStorage
 */
export function clearAllData(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Get raw data from localStorage
 */
export function getRawStorageData(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

/**
 * Get storage size in bytes
 */
export function getStorageSize(): number {
  const data = getRawStorageData();
  return data ? new Blob([data]).size : 0;
}

/**
 * Format bytes to human readable string
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}
