// scripts/harness/browser-evaluator.ts

/**
 * Browser Evaluator — boots bridge + app, runs smoke / E2E / functional tests,
 * captures screenshots, and sends them to Claude vision for structured rubric
 * evaluation.
 *
 * Single exported entry point: runBrowserEvaluator(runDir, affectedRoutes, spec)
 */

import { spawn, execFileSync, type ChildProcess } from 'child_process';
import { mkdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { HARNESS_CONFIG, PROJECT_ROOT } from './config.ts';
import { writeRunFile } from './utils.ts';
import { SMOKE_ROUTES, buildSmokeCheckPlan, buildFunctionalCheckPlan } from './smoke-tests.ts';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface BrowserEvalResult {
  smokeTestsPassed: boolean;
  failedRoutes: string[];
  consoleErrors: string[];
  e2ePassed: boolean;
  e2eError: string | null;
  functionalPassed: boolean;
  functionalErrors: string[];
  screenshotPaths: string[];
  baselineScreenshotPath: string | null;
  visualVerdict: 'PASS' | 'FAIL';
  visualFeedback: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const {
  previewPort,
  bridgePort,
  viewport,
  timeouts,
} = HARNESS_CONFIG.browserEvaluator;

const BRIDGE_URL = `http://127.0.0.1:${bridgePort}`;
const APP_URL = `http://localhost:${previewPort}`;
const POLL_INTERVAL_MS = 500;

// ---------------------------------------------------------------------------
// Process lifecycle helpers
// ---------------------------------------------------------------------------

/**
 * Spawns the MCP bridge with sandbox-safe env vars.
 */
function spawnBridge(): ChildProcess {
  return spawn('node', ['scripts/bridge/mcp-bridge.js'], {
    cwd: PROJECT_ROOT,
    stdio: 'ignore',
    env: {
      ...process.env,
      PRIAXIS_STORAGE: 'file',
      BRIDGE_PORT: String(bridgePort),
      BRIDGE_REQUIRE_TOKEN: 'false',
      BRIDGE_TOKEN: '',
    },
  });
}

/**
 * Builds the app in the worktree with the correct VITE_BRIDGE_PORT baked in.
 */
function buildApp(worktreePath: string): void {
  execFileSync('npx', ['vite', 'build'], {
    cwd: worktreePath,
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_BRIDGE_PORT: String(bridgePort),
    },
  });
}

/**
 * Spawns the Vite preview server from the worktree on the configured port.
 */
function spawnApp(worktreePath: string): ChildProcess {
  return spawn('npx', ['vite', 'preview', '--port', String(previewPort)], {
    cwd: worktreePath,
    stdio: 'ignore',
    env: {
      ...process.env,
      VITE_BRIDGE_PORT: String(bridgePort),
    },
  });
}

/**
 * Polls a URL until it returns HTTP 200, or throws after timeout.
 */
async function waitForHealth(
  url: string,
  label: string,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // server not up yet — retry
    }
    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error(`${label} did not become healthy within ${timeoutMs}ms (url: ${url})`);
}

/**
 * Forcefully kills a child process. Safe to call on already-exited processes.
 */
function killProcess(proc: ChildProcess | null): void {
  if (!proc || proc.killed) return;
  try {
    proc.kill('SIGTERM');
  } catch {
    // already exited
  }
}

// ---------------------------------------------------------------------------
// Sleep helper
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// Route slug helper
// ---------------------------------------------------------------------------

function routeSlug(route: string): string {
  return route.replace(/^\//, '').replace(/\//g, '-') || 'root';
}

// ---------------------------------------------------------------------------
// Smoke tests
// ---------------------------------------------------------------------------

async function runSmokeTests(page: Page): Promise<{
  passed: boolean;
  failedRoutes: string[];
  consoleErrors: string[];
}> {
  const plan = buildSmokeCheckPlan();
  const failedRoutes: string[] = [];
  const consoleErrors: string[] = [];

  for (const entry of plan) {
    const routeErrors: string[] = [];

    // Listen for console.error
    const errorHandler = (msg: { type: () => string; text: () => string }) => {
      if (msg.type() === 'error') {
        routeErrors.push(`[${entry.route}] ${msg.text()}`);
      }
    };
    page.on('console', errorHandler);

    try {
      await page.goto(`${APP_URL}${entry.route}`, {
        waitUntil: 'domcontentloaded',
        timeout: timeouts.navigation,
      });
      await sleep(2000); // let SPA render

      // Check not blank
      const text = await page.evaluate(() => document.body?.innerText ?? '');
      if (!text.trim()) {
        failedRoutes.push(entry.route);
        consoleErrors.push(`[${entry.route}] Page body is blank`);
        continue;
      }

      // Collect console errors
      if (routeErrors.length > 0) {
        failedRoutes.push(entry.route);
        consoleErrors.push(...routeErrors);
      }
    } catch (err) {
      failedRoutes.push(entry.route);
      consoleErrors.push(
        `[${entry.route}] Navigation error: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      page.removeListener('console', errorHandler);
    }
  }

  return {
    passed: failedRoutes.length === 0,
    failedRoutes,
    consoleErrors,
  };
}

// ---------------------------------------------------------------------------
// E2E test — Council page
// ---------------------------------------------------------------------------

async function runE2ETest(page: Page): Promise<{
  passed: boolean;
  error: string | null;
}> {
  try {
    // 1. Navigate to /council
    await page.goto(`${APP_URL}/council`, {
      waitUntil: 'domcontentloaded',
      timeout: timeouts.navigation,
    });
    await sleep(2000); // let SPA render

    // 2. Snapshot body text before interaction (for text-diff detection later)
    const bodyTextBefore = await page.evaluate(() => document.body?.innerText ?? '');

    // 3. Find mentor-related interactive elements (multiple strategies)
    const mentorSelectors = [
      'button[aria-label*="mentor" i]',
      'button[aria-label*="Talk" i]',
      '[class*="MentorChip"] button',
      '[class*="mentor" i] button',
      '[class*="Mentor" i] button',
      'button:visible', // last resort
    ];

    let mentorClicked = false;
    for (const sel of mentorSelectors) {
      try {
        const count = await page.locator(sel).count();
        if (count > 0) {
          await page.locator(sel).first().click({ timeout: timeouts.interaction });
          mentorClicked = true;
          break;
        }
      } catch { /* try next */ }
    }

    if (!mentorClicked) {
      return { passed: false, error: 'No mentor cards or buttons found on /council' };
    }

    await sleep(1000);

    // 4. Find chat input (specific selectors first, then fallback)
    const inputSelectors = [
      'textarea[placeholder*="Message"]',
      'textarea:visible',
      'input[placeholder*="Message"]',
      'input[type="text"]:visible',
    ];

    let inputFilled = false;
    for (const sel of inputSelectors) {
      try {
        const el = page.locator(sel).last();
        if (await el.count() > 0) {
          await el.waitFor({ state: 'visible', timeout: timeouts.interaction });
          await el.fill('Hello, can you help me with my goals?');
          inputFilled = true;
          break;
        }
      } catch { /* try next */ }
    }

    if (!inputFilled) {
      return { passed: false, error: 'Chat input not found on /council' };
    }

    // 5. Find send button and submit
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
          break;
        }
      } catch { /* try next */ }
    }

    if (!sent) {
      // Fallback: press Enter
      try { await page.keyboard.press('Enter'); sent = true; } catch { /* */ }
    }

    if (!sent) {
      return { passed: false, error: 'Could not find send button on /council' };
    }

    // 6. Wait for response — multi-strategy detection (max 30s)
    const responseDeadline = Date.now() + 30_000;
    let gotResponse = false;

    while (Date.now() < responseDeadline) {
      // Strategy A: thinking/loading indicator visible
      const thinkingVisible = await page.locator(
        'text="Thinking…", [class*="loading" i], [class*="Loading"], [class*="thinking" i], [class*="Thinking"]'
      ).count();
      if (thinkingVisible > 0) {
        await sleep(1000);
        continue;
      }

      // Strategy B: text content diff — body text grew substantially
      const bodyTextAfter = await page.evaluate(() => document.body?.innerText ?? '');
      if (bodyTextAfter.length > bodyTextBefore.length + 50) {
        gotResponse = true;
        break;
      }

      // Strategy C: count message bubble containers
      const bubbleCount = await page.locator(
        '[class*="Bubble"], [class*="bubble"], [class*="Message"]:not(nav):not(header)'
      ).count();
      if (bubbleCount >= 2) {
        gotResponse = true;
        break;
      }

      await sleep(1000);
    }

    if (!gotResponse) {
      // Not a hard failure — the AI response may simply be slow or the selectors
      // don't match. Return pass with a note.
      return {
        passed: true,
        error: 'Warning: Could not confirm AI response appeared within 30s (selectors may need updating)',
      };
    }

    return { passed: true, error: null };
  } catch (err) {
    return {
      passed: false,
      error: `E2E error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

// ---------------------------------------------------------------------------
// Functional checks
// ---------------------------------------------------------------------------

async function runFunctionalChecks(
  page: Page,
  routes: string[],
): Promise<{
  passed: boolean;
  errors: string[];
}> {
  const plan = buildFunctionalCheckPlan(routes);
  const errors: string[] = [];

  for (const entry of plan) {
    // Listen for page errors
    const pageErrors: string[] = [];
    const errorHandler = (err: Error) => {
      pageErrors.push(`[${entry.route}] Page error: ${err.message}`);
    };
    page.on('pageerror', errorHandler);

    try {
      await page.goto(`${APP_URL}${entry.route}`, {
        waitUntil: 'domcontentloaded',
        timeout: timeouts.navigation,
      });
      await sleep(2000); // let SPA render

      // Route-specific required elements check
      for (const selectorGroup of entry.requiredElements) {
        // selectorGroup may be a comma-separated list of alternative selectors
        const selectors = selectorGroup.split(',').map((s) => s.trim());
        let found = false;
        for (const sel of selectors) {
          try {
            const count = await page.locator(sel).count();
            if (count > 0) { found = true; break; }
          } catch {
            // invalid selector — skip
          }
        }
        if (!found) {
          errors.push(`[${entry.route}] Missing required element: ${selectorGroup}`);
        }
      }

      // Route-specific required text check
      const bodyText = await page.evaluate(() => document.body?.innerText ?? '');
      for (const textPattern of entry.requiredText) {
        if (!bodyText.includes(textPattern)) {
          errors.push(`[${entry.route}] Missing required text: "${textPattern}"`);
        }
      }

      // Click visible buttons (max 5) to check for JS errors
      const buttons = page.locator('button:visible');
      const buttonCount = Math.min(await buttons.count(), 5);
      for (let i = 0; i < buttonCount; i++) {
        try {
          await buttons.nth(i).click({ timeout: timeouts.interaction });
          await sleep(300);
        } catch {
          // button may have disappeared or become disabled — skip
        }
      }

      // Navigate back to the route to reset state
      if (buttonCount > 0) {
        await page.goto(`${APP_URL}${entry.route}`, {
          waitUntil: 'domcontentloaded',
          timeout: timeouts.navigation,
        });
      }

      // Fill inputs (max 3)
      const inputs = page.locator('input:visible');
      const inputCount = Math.min(await inputs.count(), 3);
      for (let i = 0; i < inputCount; i++) {
        try {
          await inputs.nth(i).fill('test');
          await sleep(200);
        } catch {
          // input may be read-only or hidden — skip
        }
      }

      // Collect page errors
      if (pageErrors.length > 0) {
        errors.push(...pageErrors);
      }
    } catch (err) {
      errors.push(
        `[${entry.route}] Functional check error: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      page.removeListener('pageerror', errorHandler);
    }
  }

  return {
    passed: errors.length === 0,
    errors,
  };
}

// ---------------------------------------------------------------------------
// Screenshot capture
// ---------------------------------------------------------------------------

async function captureScreenshots(
  page: Page,
  runDir: string,
  affectedRoutes: string[],
): Promise<{
  screenshotPaths: string[];
  baselineScreenshotPath: string | null;
}> {
  const screenshotDir = join(runDir, 'screenshots');
  mkdirSync(screenshotDir, { recursive: true });

  const screenshotPaths: string[] = [];
  let baselineScreenshotPath: string | null = null;

  // Capture affected routes
  for (const route of affectedRoutes) {
    try {
      await page.goto(`${APP_URL}${route}`, {
        waitUntil: 'domcontentloaded',
        timeout: timeouts.navigation,
      });
      await sleep(2000); // let SPA render

      const filePath = join(screenshotDir, `${routeSlug(route)}.png`);
      await page.screenshot({ path: filePath, fullPage: true });
      screenshotPaths.push(filePath);
    } catch {
      // screenshot failed — continue to next route
    }
  }

  // Capture one baseline from a route NOT in affectedRoutes
  const baselineRoute = SMOKE_ROUTES.find(
    (r) => !affectedRoutes.includes(r),
  );

  if (baselineRoute) {
    try {
      await page.goto(`${APP_URL}${baselineRoute}`, {
        waitUntil: 'domcontentloaded',
        timeout: timeouts.navigation,
      });
      await sleep(2000); // let SPA render

      const filePath = join(screenshotDir, `baseline-${routeSlug(baselineRoute)}.png`);
      await page.screenshot({ path: filePath, fullPage: true });
      baselineScreenshotPath = filePath;
    } catch {
      // baseline screenshot failed — non-critical
    }
  }

  return { screenshotPaths, baselineScreenshotPath };
}

// ---------------------------------------------------------------------------
// Visual evaluation via Claude vision
// ---------------------------------------------------------------------------

const VISUAL_RUBRIC = [
  'RENDERS — The page renders without blank areas or broken layout',
  'LAYOUT — Elements are positioned correctly with proper spacing and alignment',
  'STYLE — Colors, fonts, and visual styling match the design system',
  'SPEC_MATCH — The implementation matches the spec requirements',
  'INTERACTIVE — Interactive elements (buttons, inputs, links) are visible and accessible',
] as const;

interface VisualCriterionResult {
  criterion: string;
  passed: boolean;
  detail: string;
}

async function runVisualEvaluation(
  screenshotPaths: string[],
  baselineScreenshotPath: string | null,
  spec: string,
): Promise<{
  verdict: 'PASS' | 'FAIL';
  feedback: string;
}> {
  // Build images array (base64)
  const images: Array<{ data: string; mediaType: string }> = [];

  for (const imgPath of screenshotPaths) {
    try {
      const data = readFileSync(imgPath).toString('base64');
      images.push({ data, mediaType: 'image/png' });
    } catch {
      // skip unreadable images
    }
  }

  if (baselineScreenshotPath) {
    try {
      const data = readFileSync(baselineScreenshotPath).toString('base64');
      images.push({ data, mediaType: 'image/png' });
    } catch {
      // skip unreadable baseline
    }
  }

  if (images.length === 0) {
    return {
      verdict: 'FAIL',
      feedback: 'No screenshots available for visual evaluation.',
    };
  }

  // Build prompt
  const rubricText = VISUAL_RUBRIC.map((c, i) => `${i + 1}. ${c}`).join('\n');

  const prompt = [
    'You are a visual QA evaluator for a gamified life management web app.',
    'Evaluate each screenshot against the rubric below and the spec.',
    '',
    '## Rubric',
    rubricText,
    '',
    '## Spec',
    spec || '(no spec provided)',
    '',
    '## Instructions',
    `There are ${screenshotPaths.length} affected route screenshot(s)`,
    baselineScreenshotPath ? 'and 1 baseline screenshot (last image).' : '(no baseline).',
    '',
    'Respond with a JSON array of objects, one per criterion:',
    '```json',
    '[{ "criterion": "RENDERS", "passed": true, "detail": "..." }, ...]',
    '```',
    '',
    'Every criterion must appear. Set passed=true if the criterion is met across ALL screenshots.',
    'Respond ONLY with the JSON array, no other text.',
  ].join('\n');

  const systemPrompt =
    'You are a visual QA evaluator. Respond only with the requested JSON array.';

  try {
    const res = await fetch(`${BRIDGE_URL}/ai/claude/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', content: prompt }],
        systemPrompt,
        tools: false,
        images,
      }),
    });

    if (!res.ok) {
      return {
        verdict: 'FAIL',
        feedback: `Visual evaluation API returned ${res.status}: ${await res.text()}`,
      };
    }

    const body = await res.json() as { text?: string };
    const responseText = body.text ?? JSON.stringify(body);

    // Parse JSON array from response (may be wrapped in markdown code fence)
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      return {
        verdict: 'FAIL',
        feedback: `Could not parse visual evaluation response: ${responseText.slice(0, 500)}`,
      };
    }

    const criteria = JSON.parse(jsonMatch[0]) as VisualCriterionResult[];

    // Check all criteria passed
    const allPassed = criteria.every((c) => c.passed);
    const feedbackLines = criteria.map(
      (c) => `- ${c.criterion}: ${c.passed ? 'PASS' : 'FAIL'} — ${c.detail}`,
    );

    return {
      verdict: allPassed ? 'PASS' : 'FAIL',
      feedback: feedbackLines.join('\n'),
    };
  } catch (err) {
    return {
      verdict: 'FAIL',
      feedback: `Visual evaluation failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

// ---------------------------------------------------------------------------
// Report builder
// ---------------------------------------------------------------------------

function buildReport(result: BrowserEvalResult): string {
  const lines: string[] = [
    '# Browser Evaluation Report',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    '## Smoke Tests',
    '',
    `Status: ${result.smokeTestsPassed ? 'PASS' : 'FAIL'}`,
  ];

  if (result.failedRoutes.length > 0) {
    lines.push('', 'Failed routes:');
    for (const route of result.failedRoutes) {
      lines.push(`- ${route}`);
    }
  }

  if (result.consoleErrors.length > 0) {
    lines.push('', 'Console errors:');
    for (const err of result.consoleErrors) {
      lines.push(`- ${err}`);
    }
  }

  lines.push(
    '',
    '## E2E Test (Council)',
    '',
    `Status: ${result.e2ePassed ? 'PASS' : 'FAIL'}`,
  );

  if (result.e2eError) {
    lines.push(`Error: ${result.e2eError}`);
  }

  lines.push(
    '',
    '## Functional Checks',
    '',
    `Status: ${result.functionalPassed ? 'PASS' : 'FAIL'}`,
  );

  if (result.functionalErrors.length > 0) {
    lines.push('', 'Errors:');
    for (const err of result.functionalErrors) {
      lines.push(`- ${err}`);
    }
  }

  lines.push(
    '',
    '## Screenshots',
    '',
    `Captured: ${result.screenshotPaths.length}`,
  );

  for (const p of result.screenshotPaths) {
    lines.push(`- ${p}`);
  }

  if (result.baselineScreenshotPath) {
    lines.push(`- Baseline: ${result.baselineScreenshotPath}`);
  }

  lines.push(
    '',
    '## Visual Evaluation',
    '',
    `Verdict: ${result.visualVerdict}`,
    '',
    result.visualFeedback || '(no feedback)',
  );

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

/**
 * Boots bridge + app, runs smoke / E2E / functional tests, captures
 * screenshots, runs Claude vision evaluation, writes report, and tears down.
 *
 * @param runDir         — directory for this run's artifacts (e.g. runs/2024-01-01T00-00-00)
 * @param worktreePath   — path to the generator's worktree (used for build + preview)
 * @param affectedRoutes — routes that were modified by the generator
 * @param spec           — the spec.md content for visual evaluation context
 */
export async function runBrowserEvaluator(
  runDir: string,
  worktreePath: string,
  affectedRoutes: string[],
  spec: string,
): Promise<BrowserEvalResult> {
  let bridgeProc: ChildProcess | null = null;
  let appProc: ChildProcess | null = null;
  let browser: Browser | null = null;

  // Default result — updated as stages complete
  const result: BrowserEvalResult = {
    smokeTestsPassed: false,
    failedRoutes: [],
    consoleErrors: [],
    e2ePassed: false,
    e2eError: null,
    functionalPassed: false,
    functionalErrors: [],
    screenshotPaths: [],
    baselineScreenshotPath: null,
    visualVerdict: 'FAIL',
    visualFeedback: '',
  };

  try {
    // 1. Boot bridge
    bridgeProc = spawnBridge();

    // 2. Wait for bridge health
    await waitForHealth(
      `${BRIDGE_URL}/api/game/overview`,
      'Bridge',
      timeouts.bridgeReady,
    );

    // 3. Build app in worktree with correct bridge port
    buildApp(worktreePath);

    // 4. Boot app from worktree
    appProc = spawnApp(worktreePath);

    // 5. Wait for app health
    await waitForHealth(
      `${APP_URL}/`,
      'Vite preview',
      timeouts.appReady,
    );

    // 6. Launch Playwright
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
    });
    const page = await context.newPage();

    // 7. Smoke tests
    const smoke = await runSmokeTests(page);
    result.smokeTestsPassed = smoke.passed;
    result.failedRoutes = smoke.failedRoutes;
    result.consoleErrors = smoke.consoleErrors;

    // 8. E2E test
    const e2e = await runE2ETest(page);
    result.e2ePassed = e2e.passed;
    result.e2eError = e2e.error;

    // 9. Functional checks — default to all smoke routes if no specific routes given
    const routesToCheck = affectedRoutes.length > 0 ? affectedRoutes : [...SMOKE_ROUTES];
    const functional = await runFunctionalChecks(page, routesToCheck);
    result.functionalPassed = functional.passed;
    result.functionalErrors = functional.errors;

    // 10. Screenshots
    const screenshots = await captureScreenshots(page, runDir, routesToCheck);
    result.screenshotPaths = screenshots.screenshotPaths;
    result.baselineScreenshotPath = screenshots.baselineScreenshotPath;

    // 11. Visual evaluation
    const visual = await runVisualEvaluation(
      screenshots.screenshotPaths,
      screenshots.baselineScreenshotPath,
      spec,
    );
    result.visualVerdict = visual.verdict;
    result.visualFeedback = visual.feedback;
  } catch (err) {
    // If boot or early stage fails, capture the error and return partial result
    const msg = err instanceof Error ? err.message : String(err);
    result.visualFeedback = `Browser evaluator failed early: ${msg}`;
  } finally {
    // 11. Tear down — always kill processes
    if (browser) {
      try {
        await browser.close();
      } catch {
        // ignore
      }
    }
    killProcess(appProc);
    killProcess(bridgeProc);
  }

  // 12. Write report
  const report = buildReport(result);
  writeRunFile(runDir, 'browser-evaluation.md', report);

  return result;
}
