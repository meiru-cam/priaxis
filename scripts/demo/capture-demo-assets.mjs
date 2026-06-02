#!/usr/bin/env node

import { chromium } from 'playwright';
import { existsSync, mkdirSync, rmSync } from 'fs';
import { join, resolve } from 'path';
import { spawnSync } from 'child_process';
import {
  assertDemoDataIsPublicOnly,
  buildDemoForecastBoard,
  buildLocalStorageInitScript,
} from './demo-data.mjs';

const PROJECT_ROOT = resolve(import.meta.dirname, '../..');
const OUTPUT_DIR = join(PROJECT_ROOT, 'docs', 'assets', 'demo');
const VIDEO_TEMP_DIR = join(OUTPUT_DIR, '.video-temp');
const BASE_URL = process.env.DEMO_BASE_URL || 'http://localhost:3001';
const VIEWPORT = { width: 1440, height: 900 };

const screenshots = [
  { route: '/daily', file: 'daily.png' },
  { route: '/season', file: 'season.png' },
  { route: '/quest', file: 'quest.png' },
  { route: '/rewards', file: 'rewards.png' },
  { route: '/reflection', file: 'reflection.png' },
  { route: '/forecast', file: 'forecast.png' },
];

function ensureOutputDir() {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  if (existsSync(VIDEO_TEMP_DIR)) {
    rmSync(VIDEO_TEMP_DIR, { recursive: true, force: true });
  }
  mkdirSync(VIDEO_TEMP_DIR, { recursive: true });
}

async function seedContext(context) {
  await context.addInitScript(buildLocalStorageInitScript());
  await context.route('**/api/game/forecasts/board', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(buildDemoForecastBoard()),
    });
  });
  await context.route('**/api/game/forecasts/*/user-estimate', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ forecast: buildDemoForecastBoard().forecasts[0] }),
    });
  });
  await context.route('**/api/game/forecasts/*/resolution', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ forecast: buildDemoForecastBoard().forecasts[0] }),
    });
  });
  await context.route('**/api/kg/state', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        version: 1,
        state: {
          nodes: [
            { id: 'demo-value-curiosity', type: 'value', name: 'Curiosity', status: 'confirmed' },
            { id: 'demo-goal-research', type: 'goal', name: 'Build a Research Practice', status: 'confirmed' },
            { id: 'demo-pattern-small-loops', type: 'pattern', name: 'Small loops compound', status: 'confirmed' },
          ],
          edges: [],
        },
      }),
    });
  });
}

async function captureScreenshots(browser) {
  const context = await browser.newContext({ viewport: VIEWPORT });
  await seedContext(context);
  const page = await context.newPage();
  for (const shot of screenshots) {
    await page.goto(`${BASE_URL}${shot.route}`, { waitUntil: 'domcontentloaded' });
    await waitForAppContent(page);
    await page.screenshot({
      path: join(OUTPUT_DIR, shot.file),
      fullPage: false,
    });
  }
  await context.close();
}

async function maybeClick(page, role, name, timeout = 1200) {
  const locator = page.getByRole(role, { name });
  try {
    await locator.first().click({ timeout });
    return true;
  } catch {
    return false;
  }
}

async function pause(page, ms = 800) {
  await page.waitForTimeout(ms);
}

async function waitForAppContent(page) {
  await page
    .waitForFunction(
      () => !(document.body?.innerText || '').includes('Loading...'),
      { timeout: 10_000 },
    )
    .catch(() => {});
  await pause(page, 600);
}

async function captureVideo(browser) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    recordVideo: {
      dir: VIDEO_TEMP_DIR,
      size: VIEWPORT,
    },
  });
  await seedContext(context);
  const page = await context.newPage();

  await page.goto(`${BASE_URL}/season`, { waitUntil: 'domcontentloaded' });
  await waitForAppContent(page);
  await maybeClick(page, 'button', /Add Season|New Season|Create Season|Season/i);
  await pause(page, 900);
  await page.keyboard.press('Escape');
  await pause(page, 400);

  await page.goto(`${BASE_URL}/quest`, { waitUntil: 'domcontentloaded' });
  await waitForAppContent(page);
  await maybeClick(page, 'button', /Add Quest/i);
  await pause(page, 900);
  await page.keyboard.press('Escape');
  await pause(page, 400);

  await page.goto(`${BASE_URL}/daily`, { waitUntil: 'domcontentloaded' });
  await waitForAppContent(page);
  await maybeClick(page, 'button', /Add Task/i);
  await pause(page, 900);
  await page.keyboard.press('Escape');
  await pause(page, 400);

  await page.goto(`${BASE_URL}/reflection`, { waitUntil: 'domcontentloaded' });
  await waitForAppContent(page);
  await maybeClick(page, 'button', /Write weekly review/i);
  await pause(page, 900);
  await page.keyboard.press('Escape');
  await pause(page, 400);

  await page.goto(`${BASE_URL}/rewards`, { waitUntil: 'domcontentloaded' });
  await waitForAppContent(page);
  await maybeClick(page, 'button', /Redeem|I did it|Edit/i);
  await pause(page, 900);
  await page.keyboard.press('Escape');
  await pause(page, 400);

  await page.goto(`${BASE_URL}/forecast`, { waitUntil: 'domcontentloaded' });
  await waitForAppContent(page);
  await page
    .getByText(/Will I complete at least 4 focused research sessions this week/i)
    .first()
    .click({ timeout: 3000, force: true });
  await pause(page, 1400);

  const video = page.video();
  await context.close();
  if (video) {
    await video.saveAs(join(OUTPUT_DIR, 'priaxis-demo.webm'));
  }
}

function maybeCreateGif() {
  const source = join(OUTPUT_DIR, 'priaxis-demo.webm');
  const target = join(OUTPUT_DIR, 'priaxis-demo.gif');
  if (!existsSync(source)) return false;
  const probe = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  if (probe.status !== 0) return false;
  const result = spawnSync('ffmpeg', [
    '-y',
    '-i', source,
    '-vf', 'fps=10,scale=960:-1:flags=lanczos',
    '-loop', '0',
    target,
  ], { stdio: 'inherit' });
  return result.status === 0;
}

async function main() {
  assertDemoDataIsPublicOnly();
  ensureOutputDir();

  const browser = await chromium.launch();
  try {
    await captureScreenshots(browser);
    await captureVideo(browser);
  } finally {
    await browser.close();
  }

  const gifCreated = maybeCreateGif();
  rmSync(VIDEO_TEMP_DIR, { recursive: true, force: true });

  console.log(`Demo assets written to ${OUTPUT_DIR}`);
  console.log(`Screenshots: ${screenshots.map((s) => s.file).join(', ')}`);
  console.log('Video: priaxis-demo.webm');
  console.log(gifCreated ? 'GIF: priaxis-demo.gif' : 'GIF: skipped (ffmpeg not available)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
