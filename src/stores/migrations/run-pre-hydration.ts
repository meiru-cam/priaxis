/**
 * Pre-hydration side effects. Imported first in main.tsx — BEFORE any store
 * module evaluates — so these run before zustand reads/overwrites localStorage.
 */
import { runKeyNamespaceMigration } from './namespace-keys';
import { backupBeforeV2 } from './backup-pre-v23';

// Namespace cutover first, so the backup (and every store) reads the new keys.
runKeyNamespaceMigration();
backupBeforeV2();
