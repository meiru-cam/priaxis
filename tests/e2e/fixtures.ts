// tests/e2e/fixtures.ts
//
// Provides a `sandboxPage` fixture that injects sandbox data into localStorage
// before every test. Each test gets a fresh browser context for state isolation.

import { test as base, type Page, type BrowserContext } from '@playwright/test';
import { execFileSync } from 'child_process';
import { readFileSync, mkdirSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// `__dirname` is undefined in ESM; recover it from `import.meta.url`.
const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, '../..');
const SANDBOX_DIR = join(PROJECT_ROOT, 'sandbox', 'e2e-fixtures');

// Store key → file name mapping (must match sandbox.ts output)
const STORE_FILES: Record<string, string> = {
  'priaxis:game': 'earthOnlineDataV3.json',
  'priaxis:planner': 'earth-online-planner.json',
  'priaxis:ui': 'uiSettings.json',
  'earth-online-chat-storage-v3': 'earth-online-chat-storage-v3.json',
  'priaxis:pomodoro': 'pomodoroState.json',
  'flashcard-storage': 'flashcard-storage.json',
  'sr-storage': 'sr-storage.json',
  'priaxis:journal': 'earth-online-journal.json',
};

// ---------------------------------------------------------------------------
// Sandbox data generation
// ---------------------------------------------------------------------------

let _sandboxGenerated = false;
let _sandboxInjections: string = '';

function ensureSandboxData(): string {
  if (_sandboxGenerated) return _sandboxInjections;

  mkdirSync(SANDBOX_DIR, { recursive: true });

  try {
    execFileSync('npx', ['tsx', 'scripts/harness/sandbox.ts', 'init', '--data-dir', SANDBOX_DIR], {
      cwd: PROJECT_ROOT,
      stdio: 'pipe',
    });
  } catch (err) {
    console.warn('Warning: sandbox init failed, tests will run with empty state');
    _sandboxGenerated = true;
    _sandboxInjections = '';
    return '';
  }

  const injections: string[] = [];
  for (const [key, file] of Object.entries(STORE_FILES)) {
    try {
      const data = readFileSync(join(SANDBOX_DIR, file), 'utf8');
      const escaped = data
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\n/g, '\\n');
      injections.push(`localStorage.setItem('${key}', '${escaped}');`);
    } catch {
      // skip missing files
    }
  }

  _sandboxInjections = injections.join('\n');
  _sandboxGenerated = true;
  return _sandboxInjections;
}

// ---------------------------------------------------------------------------
// Restart modal suppression
// ---------------------------------------------------------------------------

function buildRestartSuppression(): string {
  return `
    (function() {
      const KEY = 'priaxis:game';
      const raw = localStorage.getItem(KEY);
      const year = new Date().getFullYear();
      const execLog = [
        { id: 'test-jan', windowId: 'restart_jan_1', windowYear: year, executedAt: new Date().toISOString(), isCatchUp: false },
        { id: 'test-jun', windowId: 'restart_jun_18', windowYear: year, executedAt: new Date().toISOString(), isCatchUp: false },
      ];
      if (raw) {
        try {
          const store = JSON.parse(raw);
          if (store.state) {
            store.state.restartExecutionLog = execLog;
            store.state.restartWindows = (store.state.restartWindows || []).map(
              function(w) { return Object.assign({}, w, { enabled: false }); }
            );
            localStorage.setItem(KEY, JSON.stringify(store));
          }
        } catch(e) {}
      }
    })();
  `;
}

// ---------------------------------------------------------------------------
// Custom state override builder
// ---------------------------------------------------------------------------

/**
 * Build a localStorage init script that patches specific store state values.
 * Use this for scenarios that need state beyond the default sandbox data
 * (e.g., all tasks overdue, empty state, specific reward pool contents).
 *
 * @param storeKey - The localStorage key (e.g., 'priaxis:game')
 * @param patchFn - A stringified function body that receives `state` and mutates it
 */
export function buildStatePatch(storeKey: string, patchFn: string): string {
  return `
    (function() {
      const raw = localStorage.getItem('${storeKey}');
      if (!raw) return;
      try {
        const store = JSON.parse(raw);
        if (store.state) {
          (function(state) { ${patchFn} })(store.state);
          localStorage.setItem('${storeKey}', JSON.stringify(store));
        }
      } catch(e) {}
    })();
  `;
}

// ---------------------------------------------------------------------------
// Fixture type extensions
// ---------------------------------------------------------------------------

type SandboxFixtures = {
  sandboxPage: Page;
  sandboxContext: BrowserContext;
};

// ---------------------------------------------------------------------------
// Exported test with sandbox fixtures
// ---------------------------------------------------------------------------

export const test = base.extend<SandboxFixtures>({
  sandboxContext: async ({ browser }, use) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });

    // Inject sandbox data into localStorage before any page loads
    const sandboxScript = ensureSandboxData();
    if (sandboxScript) {
      await context.addInitScript(sandboxScript);
    }

    // Suppress restart modal
    await context.addInitScript(buildRestartSuppression());

    await use(context);
    await context.close();
  },

  sandboxPage: async ({ sandboxContext }, use) => {
    const page = await sandboxContext.newPage();
    await use(page);
    await page.close();
  },
});

export { expect } from '@playwright/test';
export { buildStatePatch as patchState };
