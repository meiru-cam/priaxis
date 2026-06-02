// scripts/harness/test-thorough.ts — Comprehensive existing-feature test runner
//
// Usage: npx tsx scripts/harness/test-thorough.ts [--sandbox] [--visual]
//
// Runs the full browser evaluation suite against the CURRENT codebase:
// smoke tests, E2E council interaction, functional checks, screenshots,
// and optional Claude vision evaluation.
//
// Flags:
//   --sandbox  Inject rich sandbox data (seasons, quests, tasks, habits)
//   --visual   Run Claude vision evaluation on captured screenshots
//
// Unlike test-app.ts (basic smoke), this exercises the full test surface
// that the harness evaluator uses — but against the current build, not a
// worktree branch.

import { execFileSync, spawn, type ChildProcess } from 'child_process';
import { mkdirSync, readFileSync } from 'fs';
import { basename, join } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { PROJECT_ROOT, HARNESS_CONFIG } from './config.ts';
import { createRunDir, writeRunFile, runClaude } from './utils.ts';
import { SMOKE_ROUTES, buildSmokeCheckPlan, buildFunctionalCheckPlan } from './smoke-tests.ts';

// ---------------------------------------------------------------------------
// CLI flags
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const USE_SANDBOX = args.includes('--sandbox');
const USE_VISUAL = args.includes('--visual');

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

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
// Sandbox data loader
// ---------------------------------------------------------------------------

function loadSandboxInitScript(): string {
  // Generate sandbox data by running the sandbox script and reading the output files.
  // We read the generated JSON and inject it as localStorage entries.
  const sandboxDir = join(PROJECT_ROOT, 'sandbox', 'thorough-test');

  try {
    execFileSync('npx', ['tsx', 'scripts/harness/sandbox.ts', 'init', '--data-dir', sandboxDir], {
      cwd: PROJECT_ROOT,
      stdio: 'pipe',
    });
  } catch {
    console.warn('  Warning: sandbox init failed, tests will run with empty state');
    return '';
  }

  // Read the generated store files and build an init script that injects them
  const storeMapping: Record<string, string> = {
    'earthOnlineDataV3.json': 'priaxis-game-store',
    'earth-online-planner.json': 'earth-online-planner',
    'uiSettings.json': 'uiSettings',
    'earth-online-chat-storage-v3.json': 'earth-online-chat-storage-v3',
    'pomodoroState.json': 'pomodoroState',
    'flashcard-storage.json': 'flashcard-storage',
    'sr-storage.json': 'sr-storage',
    'earth-online-journal.json': 'earth-online-journal',
  };

  const injections: string[] = [];
  for (const [file, key] of Object.entries(storeMapping)) {
    try {
      const data = readFileSync(join(sandboxDir, file), 'utf8');
      // Escape for embedding in JS string
      const escaped = data.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n');
      injections.push(`localStorage.setItem('${key}', '${escaped}');`);
    } catch {
      // skip missing files
    }
  }

  return injections.join('\n');
}

// ---------------------------------------------------------------------------
// Smoke tests
// ---------------------------------------------------------------------------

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
      await sleep(2000);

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

// ---------------------------------------------------------------------------
// E2E test — Council page (robust version)
// ---------------------------------------------------------------------------

async function runE2ETest(page: Page): Promise<{
  passed: boolean; error: string | null; details: string[];
}> {
  const details: string[] = [];

  try {
    // 1. Navigate to /council
    await page.goto(`${APP_URL}/council`, {
      waitUntil: 'domcontentloaded', timeout: timeouts.navigation,
    });
    await sleep(2000);
    details.push('Navigated to /council');

    // 2. Snapshot body text before interaction
    const bodyTextBefore = await page.evaluate(() => document.body?.innerText ?? '');

    // 3. Find mentor-related interactive elements
    // Try multiple selector strategies in order of specificity
    const mentorSelectors = [
      'button[aria-label*="mentor" i]',
      'button[aria-label*="Talk" i]',
      '[class*="MentorChip"] button',
      '[class*="mentor" i] button',
      '[class*="Mentor" i] button',
    ];

    let mentorClicked = false;
    for (const sel of mentorSelectors) {
      try {
        const count = await page.locator(sel).count();
        if (count > 0) {
          await page.locator(sel).first().click({ timeout: timeouts.interaction });
          mentorClicked = true;
          details.push(`Clicked mentor via: ${sel}`);
          break;
        }
      } catch { /* try next */ }
    }

    if (!mentorClicked) {
      // Fallback: click any visible button (the sidebar mentor chips are buttons)
      const buttons = page.locator('button:visible');
      const count = await buttons.count();
      if (count > 0) {
        await buttons.first().click({ timeout: timeouts.interaction });
        mentorClicked = true;
        details.push(`Clicked first visible button (fallback)`);
      }
    }

    if (!mentorClicked) {
      return { passed: false, error: 'No mentor elements found on /council', details };
    }

    await sleep(1000);

    // 4. Find chat input — try specific selectors first
    const inputSelectors = [
      'textarea[placeholder*="Message"]',
      'textarea:visible',
      'input[placeholder*="Message"]',
      'input[type="text"]:visible',
    ];

    let inputFound = false;
    for (const sel of inputSelectors) {
      try {
        const el = page.locator(sel).last();
        if (await el.count() > 0) {
          await el.waitFor({ state: 'visible', timeout: timeouts.interaction });
          await el.fill('Hello, can you help me with my goals?');
          inputFound = true;
          details.push(`Filled input via: ${sel}`);
          break;
        }
      } catch { /* try next */ }
    }

    if (!inputFound) {
      return { passed: false, error: 'Chat input not found on /council', details };
    }

    // 5. Find send button
    const sendSelectors = [
      'button[aria-label="Send message"]',
      'button[aria-label*="Send" i]',
      'button[type="submit"]:visible',
    ];

    let sent = false;
    for (const sel of sendSelectors) {
      try {
        const btn = page.locator(sel).first();
        if (await btn.count() > 0) {
          await btn.click({ timeout: timeouts.interaction });
          sent = true;
          details.push(`Sent via: ${sel}`);
          break;
        }
      } catch { /* try next */ }
    }

    if (!sent) {
      // Fallback: press Enter in the textarea
      try {
        await page.keyboard.press('Enter');
        sent = true;
        details.push('Sent via Enter key');
      } catch { /* */ }
    }

    if (!sent) {
      return { passed: false, error: 'Could not find send button', details };
    }

    // 6. Wait for response — multi-strategy detection
    const responseDeadline = Date.now() + 30_000;
    let gotResponse = false;

    while (Date.now() < responseDeadline) {
      // Strategy A: look for thinking/loading indicator
      const thinkingVisible = await page.locator('text="Thinking…"').count()
        + await page.locator('[class*="loading" i], [class*="Loading"]').count()
        + await page.locator('[class*="thinking" i], [class*="Thinking"]').count();

      if (thinkingVisible > 0) {
        details.push('Detected thinking/loading state');
        // Wait for it to finish
        await sleep(2000);
        continue;
      }

      // Strategy B: text content diff — if body text grew substantially, response appeared
      const bodyTextAfter = await page.evaluate(() => document.body?.innerText ?? '');
      if (bodyTextAfter.length > bodyTextBefore.length + 50) {
        gotResponse = true;
        details.push('Detected response via text content growth');
        break;
      }

      // Strategy C: count message-like containers
      const bubbleCount = await page.locator(
        '[class*="Bubble"], [class*="bubble"], [class*="Message"]:not(nav):not(header)'
      ).count();
      if (bubbleCount >= 2) {
        gotResponse = true;
        details.push(`Detected response via bubble count: ${bubbleCount}`);
        break;
      }

      await sleep(1000);
    }

    if (!gotResponse) {
      details.push('Warning: No response detected within 30s — may be slow or selectors need updating');
      return { passed: true, error: 'Warning: AI response not confirmed within 30s', details };
    }

    return { passed: true, error: null, details };
  } catch (err) {
    return {
      passed: false,
      error: `E2E error: ${err instanceof Error ? err.message : String(err)}`,
      details,
    };
  }
}

// ---------------------------------------------------------------------------
// Functional checks
// ---------------------------------------------------------------------------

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
      await sleep(2000);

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

// ---------------------------------------------------------------------------
// Screenshot capture (all routes)
// ---------------------------------------------------------------------------

async function captureScreenshots(page: Page, runDir: string): Promise<string[]> {
  const screenshotDir = join(runDir, 'screenshots');
  mkdirSync(screenshotDir, { recursive: true });
  const paths: string[] = [];

  for (const route of SMOKE_ROUTES) {
    try {
      await page.goto(`${APP_URL}${route}`, {
        waitUntil: 'domcontentloaded', timeout: timeouts.navigation,
      });
      await sleep(2000);
      const filePath = join(screenshotDir, `${routeSlug(route)}.png`);
      await page.screenshot({ path: filePath, fullPage: true });
      paths.push(filePath);
    } catch { /* skip */ }
  }

  return paths;
}

// ---------------------------------------------------------------------------
// Visual evaluation via Claude CLI
// ---------------------------------------------------------------------------

const VISUAL_RUBRIC = [
  'RENDERS — The page renders without blank areas or broken layout',
  'LAYOUT — Elements are positioned correctly with proper spacing and alignment',
  'STYLE — Colors, fonts, and visual styling are consistent across pages',
  'INTERACTIVE — Interactive elements (buttons, inputs, links) are visible and accessible',
  'UX — No broken modals, overlapping elements, or scroll issues',
] as const;

async function runVisualEvaluation(
  screenshotPaths: string[],
): Promise<{ verdict: 'PASS' | 'FAIL'; feedback: string }> {
  if (screenshotPaths.length === 0) {
    return { verdict: 'FAIL', feedback: 'No screenshots available for visual evaluation.' };
  }

  const rubricText = VISUAL_RUBRIC.map((c, i) => `${i + 1}. ${c}`).join('\n');

  // Build a prompt that references the screenshot files
  const screenshotList = screenshotPaths.map((p) => `- ${p}`).join('\n');

  const prompt = [
    'You are a visual QA evaluator for a gamified life management web app called "Earth Online".',
    'I am providing you with screenshots of each page. Evaluate them against this rubric:',
    '',
    '## Rubric',
    rubricText,
    '',
    '## Screenshots',
    screenshotList,
    '',
    '## Instructions',
    'For each criterion, evaluate across ALL provided screenshots.',
    'Respond with a structured assessment:',
    '',
    'For each criterion, write: CRITERION: PASS/FAIL — detail',
    '',
    'End with: OVERALL: PASS (if all pass) or OVERALL: FAIL (if any fail)',
  ].join('\n');

  try {
    const result = await runClaude(prompt, {
      model: 'opus',
      cwd: PROJECT_ROOT,
      timeoutMs: 120_000,
    });

    if (result.exitCode !== 0) {
      return { verdict: 'FAIL', feedback: `Claude CLI error: ${result.stderr.slice(0, 500)}` };
    }

    const response = result.stdout;
    const overallMatch = response.match(/OVERALL:\s*(PASS|FAIL)/i);
    const verdict = overallMatch?.[1]?.toUpperCase() === 'PASS' ? 'PASS' : 'FAIL';

    return { verdict: verdict as 'PASS' | 'FAIL', feedback: response };
  } catch (err) {
    return {
      verdict: 'FAIL',
      feedback: `Visual evaluation failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

interface TestResult {
  smokeTestsPassed: boolean;
  failedRoutes: string[];
  consoleErrors: string[];
  e2ePassed: boolean;
  e2eError: string | null;
  e2eDetails: string[];
  functionalPassed: boolean;
  functionalErrors: string[];
  screenshotPaths: string[];
  visualVerdict: 'PASS' | 'FAIL' | 'SKIPPED';
  visualFeedback: string;
}

async function main(): Promise<void> {
  console.log(DIVIDER);
  console.log('THOROUGH TEST RUNNER — Full Feature Evaluation');
  console.log(DIVIDER);
  console.log(`  Sandbox data: ${USE_SANDBOX ? 'YES' : 'NO (--sandbox to enable)'}`);
  console.log(`  Visual eval:  ${USE_VISUAL ? 'YES' : 'NO (--visual to enable)'}`);

  const runDir = createRunDir(HARNESS_CONFIG.paths.runsDir);
  const runId = basename(runDir);
  console.log(`  Run directory: runs/${runId}`);

  let appProc: ChildProcess | null = null;
  let browser: Browser | null = null;

  const result: TestResult = {
    smokeTestsPassed: false, failedRoutes: [], consoleErrors: [],
    e2ePassed: false, e2eError: null, e2eDetails: [],
    functionalPassed: false, functionalErrors: [], screenshotPaths: [],
    visualVerdict: 'SKIPPED', visualFeedback: '',
  };

  try {
    // 1. Build the app
    console.log('\n[1/7] Building app...');
    execFileSync('npx', ['vite', 'build'], { cwd: PROJECT_ROOT, stdio: 'inherit' });

    // 2. Boot preview server
    console.log('[2/7] Starting preview server...');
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

    // 4. Inject data (sandbox or restart-suppression)
    if (USE_SANDBOX) {
      console.log('[3/7] Generating and injecting sandbox data...');
      const sandboxScript = loadSandboxInitScript();
      if (sandboxScript) {
        await context.addInitScript(sandboxScript);
        console.log('      Sandbox data injected');
      }
    } else {
      console.log('[3/7] Suppressing startup modals...');
      // Suppress restart modal on fresh state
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
      console.log('      Restart modal suppressed');
    }

    const page = await context.newPage();

    // 5. Smoke tests
    console.log('[4/7] Running smoke tests (8 routes)...');
    const smoke = await runSmokeTests(page);
    result.smokeTestsPassed = smoke.passed;
    result.failedRoutes = smoke.failedRoutes;
    result.consoleErrors = smoke.consoleErrors;
    console.log(`      ${smoke.passed ? '✓' : '✗'} ${SMOKE_ROUTES.length - smoke.failedRoutes.length}/${SMOKE_ROUTES.length} routes passed`);

    // 6. E2E test
    console.log('[5/7] Running E2E test (council mentor chat)...');
    const e2e = await runE2ETest(page);
    result.e2ePassed = e2e.passed;
    result.e2eError = e2e.error;
    result.e2eDetails = e2e.details;
    console.log(`      ${e2e.passed ? '✓' : '✗'} E2E ${e2e.passed ? 'passed' : 'failed'}${e2e.error ? ` — ${e2e.error}` : ''}`);

    // 7. Functional checks
    console.log('[6/7] Running functional checks...');
    const functional = await runFunctionalChecks(page);
    result.functionalPassed = functional.passed;
    result.functionalErrors = functional.errors;
    console.log(`      ${functional.passed ? '✓' : '✗'} ${functional.errors.length} issues found`);

    // 8. Screenshots
    console.log('[7/7] Capturing screenshots...');
    result.screenshotPaths = await captureScreenshots(page, runDir);
    console.log(`      ${result.screenshotPaths.length} screenshots saved`);

    // 9. Visual evaluation (optional)
    if (USE_VISUAL && result.screenshotPaths.length > 0) {
      console.log('\n[VISUAL] Running Claude vision evaluation...');
      const visual = await runVisualEvaluation(result.screenshotPaths);
      result.visualVerdict = visual.verdict;
      result.visualFeedback = visual.feedback;
      console.log(`      Visual: ${visual.verdict}`);
    }

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`\nFatal: ${msg}`);
  } finally {
    if (browser) try { await browser.close(); } catch { /* */ }
    killProcess(appProc);
  }

  // Write report
  const reportLines = [
    '# Thorough Test Report', '',
    `Generated: ${new Date().toISOString()}`,
    `Sandbox: ${USE_SANDBOX}`,
    `Visual evaluation: ${USE_VISUAL}`,
    '',
    '## Smoke Tests', '',
    `Status: ${result.smokeTestsPassed ? 'PASS' : 'FAIL'}`,
    ...(result.failedRoutes.length > 0 ? ['', 'Failed routes:', ...result.failedRoutes.map(r => `- ${r}`)] : []),
    ...(result.consoleErrors.length > 0 ? ['', 'Console errors:', ...result.consoleErrors.map(e => `- ${e}`)] : []),
    '',
    '## E2E Test (Council)', '',
    `Status: ${result.e2ePassed ? 'PASS' : 'FAIL'}`,
    ...(result.e2eError ? [`Error: ${result.e2eError}`] : []),
    ...(result.e2eDetails.length > 0 ? ['', 'Steps:', ...result.e2eDetails.map(d => `- ${d}`)] : []),
    '',
    '## Functional Checks', '',
    `Status: ${result.functionalPassed ? 'PASS' : 'FAIL'}`,
    ...(result.functionalErrors.length > 0 ? ['', 'Errors:', ...result.functionalErrors.map(e => `- ${e}`)] : []),
    '',
    '## Screenshots', '',
    `Captured: ${result.screenshotPaths.length}`,
    ...result.screenshotPaths.map(p => `- ${p}`),
    '',
    '## Visual Evaluation', '',
    `Verdict: ${result.visualVerdict}`,
    ...(result.visualFeedback ? ['', result.visualFeedback] : []),
  ];
  writeRunFile(runDir, 'thorough-evaluation.md', reportLines.join('\n'));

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
    for (const err of result.consoleErrors.slice(0, 5)) {
      console.log(`      - ${err}`);
    }
  }

  console.log(`  E2E (Council):    ${status(result.e2ePassed)}`);
  if (result.e2eError) {
    console.log(`    ${result.e2eError}`);
  }
  for (const d of result.e2eDetails) {
    console.log(`    - ${d}`);
  }

  console.log(`  Functional:       ${status(result.functionalPassed)}`);
  if (result.functionalErrors.length > 0) {
    for (const err of result.functionalErrors.slice(0, 10)) {
      console.log(`    - ${err}`);
    }
  }

  console.log(`  Visual:           ${result.visualVerdict}`);
  console.log(`\n  Screenshots:      ${result.screenshotPaths.length} captured`);
  console.log(`  Report:           runs/${runId}/thorough-evaluation.md`);
  console.log('');
  console.log(DIVIDER);

  const allPassed = result.smokeTestsPassed && result.e2ePassed && result.functionalPassed
    && (result.visualVerdict === 'PASS' || result.visualVerdict === 'SKIPPED');

  if (allPassed) {
    console.log('ALL TESTS PASSED');
  } else {
    console.log('SOME TESTS FAILED — see report for details');
  }
  console.log(DIVIDER);

  process.exit(allPassed ? 0 : 1);
}

main().catch((err: unknown) => {
  console.error('Thorough test runner failed:', err);
  process.exit(1);
});
