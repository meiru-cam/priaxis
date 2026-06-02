// scripts/harness/test-app.ts — Standalone browser test runner
//
// Usage: npx tsx scripts/harness/test-app.ts
//
// Builds the current app, boots preview server, runs all smoke / functional
// tests with Playwright, captures screenshots, writes a report.
//
// NOTE: This tests the frontend in isolation (no bridge needed). The app
// uses localStorage for state, so it boots with default/empty data.

import { execFileSync, spawn, type ChildProcess } from 'child_process';
import { mkdirSync } from 'fs';
import { basename, join } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { PROJECT_ROOT, HARNESS_CONFIG } from './config.ts';
import { createRunDir, writeRunFile } from './utils.ts';
import { SMOKE_ROUTES, buildSmokeCheckPlan, buildFunctionalCheckPlan } from './smoke-tests.ts';

const DIVIDER = '='.repeat(60);
const PREVIEW_PORT = HARNESS_CONFIG.browserEvaluator.previewPort;
const APP_URL = `http://localhost:${PREVIEW_PORT}`;
const { viewport, timeouts } = HARNESS_CONFIG.browserEvaluator;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function routeSlug(route: string): string {
  return route.replace(/^\//, '').replace(/\//g, '-') || 'root';
}

async function waitForHealth(url: string, label: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await sleep(500);
  }
  throw new Error(`${label} did not become healthy within ${timeoutMs}ms (url: ${url})`);
}

function killProcess(proc: ChildProcess | null): void {
  if (!proc || proc.killed) return;
  try { proc.kill('SIGTERM'); } catch { /* already exited */ }
}

// ---------------------------------------------------------------------------
// Test stages
// ---------------------------------------------------------------------------

interface TestResult {
  smokeTestsPassed: boolean;
  failedRoutes: string[];
  consoleErrors: string[];
  functionalPassed: boolean;
  functionalErrors: string[];
  screenshotPaths: string[];
}

async function runSmokeTests(page: Page): Promise<{
  passed: boolean; failedRoutes: string[]; consoleErrors: string[];
}> {
  const plan = buildSmokeCheckPlan();
  const failedRoutes: string[] = [];
  const consoleErrors: string[] = [];

  for (const entry of plan) {
    const routeErrors: string[] = [];
    const errorHandler = (msg: { type: () => string; text: () => string }) => {
      if (msg.type() === 'error') routeErrors.push(`[${entry.route}] ${msg.text()}`);
    };
    page.on('console', errorHandler);

    try {
      await page.goto(`${APP_URL}${entry.route}`, {
        waitUntil: 'domcontentloaded', timeout: timeouts.navigation,
      });
      await sleep(2000); // let SPA render

      const text = await page.evaluate(() => document.body?.innerText ?? '');
      if (!text.trim()) {
        failedRoutes.push(entry.route);
        consoleErrors.push(`[${entry.route}] Page body is blank`);
        continue;
      }

      if (routeErrors.length > 0) {
        failedRoutes.push(entry.route);
        consoleErrors.push(...routeErrors);
      }
    } catch (err) {
      failedRoutes.push(entry.route);
      consoleErrors.push(`[${entry.route}] Navigation error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      page.removeListener('console', errorHandler);
    }
  }

  return { passed: failedRoutes.length === 0, failedRoutes, consoleErrors };
}

async function runFunctionalChecks(page: Page): Promise<{
  passed: boolean; errors: string[];
}> {
  const plan = buildFunctionalCheckPlan([...SMOKE_ROUTES]);
  const errors: string[] = [];

  for (const entry of plan) {
    const pageErrors: string[] = [];
    const errorHandler = (err: Error) => {
      pageErrors.push(`[${entry.route}] Page error: ${err.message}`);
    };
    page.on('pageerror', errorHandler);

    try {
      await page.goto(`${APP_URL}${entry.route}`, {
        waitUntil: 'domcontentloaded', timeout: timeouts.navigation,
      });
      await sleep(2000); // let SPA render

      // Route-specific required elements
      for (const selectorGroup of entry.requiredElements) {
        const selectors = selectorGroup.split(',').map((s) => s.trim());
        let found = false;
        for (const sel of selectors) {
          try {
            if (await page.locator(sel).count() > 0) { found = true; break; }
          } catch { /* invalid selector */ }
        }
        if (!found) {
          errors.push(`[${entry.route}] Missing required element: ${selectorGroup}`);
        }
      }

      // Route-specific required text
      const bodyText = await page.evaluate(() => document.body?.innerText ?? '');
      for (const textPattern of entry.requiredText) {
        if (!bodyText.includes(textPattern)) {
          errors.push(`[${entry.route}] Missing required text: "${textPattern}"`);
        }
      }

      // Click visible buttons (max 3) to check for JS errors
      const buttons = page.locator('button:visible');
      const buttonCount = Math.min(await buttons.count(), 3);
      for (let i = 0; i < buttonCount; i++) {
        try {
          await buttons.nth(i).click({ timeout: timeouts.interaction });
          await sleep(300);
        } catch { /* skip */ }
      }

      if (pageErrors.length > 0) errors.push(...pageErrors);
    } catch (err) {
      errors.push(`[${entry.route}] Functional check error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      page.removeListener('pageerror', errorHandler);
    }
  }

  return { passed: errors.length === 0, errors };
}

async function captureScreenshots(page: Page, runDir: string): Promise<string[]> {
  const screenshotDir = join(runDir, 'screenshots');
  mkdirSync(screenshotDir, { recursive: true });
  const paths: string[] = [];

  for (const route of SMOKE_ROUTES) {
    try {
      await page.goto(`${APP_URL}${route}`, {
        waitUntil: 'domcontentloaded', timeout: timeouts.navigation,
      });
      await sleep(2000); // let SPA render
      const filePath = join(screenshotDir, `${routeSlug(route)}.png`);
      await page.screenshot({ path: filePath, fullPage: true });
      paths.push(filePath);
    } catch { /* skip */ }
  }

  return paths;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  console.log(DIVIDER);
  console.log('BROWSER TEST RUNNER — Full App Test');
  console.log(DIVIDER);

  const runDir = createRunDir(HARNESS_CONFIG.paths.runsDir);
  const runId = basename(runDir);
  console.log(`\nRun directory: runs/${runId}`);

  let appProc: ChildProcess | null = null;
  let browser: Browser | null = null;

  const result: TestResult = {
    smokeTestsPassed: false, failedRoutes: [], consoleErrors: [],
    functionalPassed: false, functionalErrors: [], screenshotPaths: [],
  };

  try {
    // 1. Build the app
    console.log('\n[1/5] Building app...');
    execFileSync('npx', ['vite', 'build'], { cwd: PROJECT_ROOT, stdio: 'inherit' });

    // 2. Boot preview server
    console.log('[2/5] Starting preview server...');
    appProc = spawn('npx', ['vite', 'preview', '--port', String(PREVIEW_PORT)], {
      cwd: PROJECT_ROOT, stdio: 'ignore',
    });
    await waitForHealth(`${APP_URL}/`, 'Vite preview', timeouts.appReady);
    console.log(`      Preview running at ${APP_URL}`);

    // 3. Launch browser
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
    });
    const page = await context.newPage();

    // 4. Suppress Restart Planning modal by injecting state before app boots
    console.log('[3/6] Suppressing startup modals...');
    // This script runs before every page load, patching localStorage
    // before Zustand hydrates — prevents the restart modal from opening
    await context.addInitScript(() => {
      const KEY = 'priaxis-game-store';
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
              (w: Record<string, unknown>) => ({ ...w, enabled: false })
            );
            localStorage.setItem(KEY, JSON.stringify(store));
          }
        } catch { /* ignore */ }
      }
    });
    console.log('      Init script injected — restart modal suppressed');

    // 5. Smoke tests
    console.log('[4/6] Running smoke tests (8 routes)...');
    const smoke = await runSmokeTests(page);
    result.smokeTestsPassed = smoke.passed;
    result.failedRoutes = smoke.failedRoutes;
    result.consoleErrors = smoke.consoleErrors;
    console.log(`      ${smoke.passed ? '✓' : '✗'} ${SMOKE_ROUTES.length - smoke.failedRoutes.length}/${SMOKE_ROUTES.length} routes passed`);

    // 6. Functional checks
    console.log('[5/6] Running functional checks...');
    const functional = await runFunctionalChecks(page);
    result.functionalPassed = functional.passed;
    result.functionalErrors = functional.errors;
    console.log(`      ${functional.passed ? '✓' : '✗'} ${functional.errors.length} issues found`);

    // 7. Screenshots
    console.log('[6/6] Capturing screenshots...');
    result.screenshotPaths = await captureScreenshots(page, runDir);
    console.log(`      ${result.screenshotPaths.length} screenshots saved`);

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`\nFatal: ${msg}`);
  } finally {
    if (browser) try { await browser.close(); } catch { /* */ }
    killProcess(appProc);
  }

  // Write report
  const reportLines = [
    '# Browser Test Report', '',
    `Generated: ${new Date().toISOString()}`, '',
    '## Smoke Tests', '',
    `Status: ${result.smokeTestsPassed ? 'PASS' : 'FAIL'}`,
    ...(result.failedRoutes.length > 0 ? ['', 'Failed routes:', ...result.failedRoutes.map(r => `- ${r}`)] : []),
    ...(result.consoleErrors.length > 0 ? ['', 'Console errors:', ...result.consoleErrors.map(e => `- ${e}`)] : []),
    '', '## Functional Checks', '',
    `Status: ${result.functionalPassed ? 'PASS' : 'FAIL'}`,
    ...(result.functionalErrors.length > 0 ? ['', 'Errors:', ...result.functionalErrors.map(e => `- ${e}`)] : []),
    '', '## Screenshots', '',
    `Captured: ${result.screenshotPaths.length}`,
    ...result.screenshotPaths.map(p => `- ${p}`),
  ];
  writeRunFile(runDir, 'browser-evaluation.md', reportLines.join('\n'));

  // Print summary
  console.log('');
  console.log(DIVIDER);
  console.log('RESULTS');
  console.log(DIVIDER);

  const status = (passed: boolean) => passed ? '✓ PASS' : '✗ FAIL';

  console.log(`\n  Smoke Tests:      ${status(result.smokeTestsPassed)}`);
  if (result.failedRoutes.length > 0) {
    console.log(`    Failed routes: ${result.failedRoutes.join(', ')}`);
  }
  if (result.consoleErrors.length > 0) {
    console.log(`    Console errors: ${result.consoleErrors.length}`);
    for (const err of result.consoleErrors.slice(0, 5)) {
      console.log(`      - ${err}`);
    }
    if (result.consoleErrors.length > 5) {
      console.log(`      ... and ${result.consoleErrors.length - 5} more`);
    }
  }

  console.log(`  Functional:       ${status(result.functionalPassed)}`);
  if (result.functionalErrors.length > 0) {
    for (const err of result.functionalErrors.slice(0, 10)) {
      console.log(`    - ${err}`);
    }
    if (result.functionalErrors.length > 10) {
      console.log(`    ... and ${result.functionalErrors.length - 10} more`);
    }
  }

  console.log(`\n  Screenshots:      ${result.screenshotPaths.length} captured`);
  console.log(`  Report:           runs/${runId}/browser-evaluation.md`);
  console.log('');
  console.log(DIVIDER);

  const allPassed = result.smokeTestsPassed && result.functionalPassed;

  if (allPassed) {
    console.log('ALL TESTS PASSED');
  } else {
    console.log('SOME TESTS FAILED — see report for details');
  }
  console.log(DIVIDER);

  process.exit(allPassed ? 0 : 1);
}

main().catch((err: unknown) => {
  console.error('Browser test runner failed:', err);
  process.exit(1);
});
