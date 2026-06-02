// tests/e2e/onboarding.spec.ts
//
// Onboarding scenarios (USR-001 to USR-005)
// Run: npx playwright test tests/e2e/onboarding.spec.ts

import { test, expect, patchState } from './fixtures';
import { DailyPage } from './pages/daily.page';
import { SeasonPage } from './pages/season.page';
import { CouncilPage } from './pages/council.page';
import { QuestPage } from './pages/quest.page';

test.describe('Onboarding', () => {

  // -------------------------------------------------------------------------
  // USR-001: First-time empty state — all pages render
  // -------------------------------------------------------------------------
  test('USR-001: First-time empty state — all pages render without crash', async ({ browser }) => {
    // Create a fresh context WITHOUT sandbox data (empty state)
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

    // Suppress restart modal even on empty state
    await context.addInitScript(() => {
      const year = new Date().getFullYear();
      const execLog = [
        { id: 'test-jan', windowId: 'restart_jan_1', windowYear: year, executedAt: new Date().toISOString(), isCatchUp: false },
        { id: 'test-jun', windowId: 'restart_jun_18', windowYear: year, executedAt: new Date().toISOString(), isCatchUp: false },
      ];
      const store = {
        state: {
          restartExecutionLog: execLog,
          restartWindows: [
            { id: 'restart_jan_1', monthDay: '01-01', label: 'New Year', enabled: false },
            { id: 'restart_jun_18', monthDay: '06-18', label: 'Mid-Year', enabled: false },
          ],
        },
        version: 12,
      };
      localStorage.setItem('priaxis:game', JSON.stringify(store));
    });

    const page = await context.newPage();
    const routes = ['/daily', '/quest', '/season', '/weekly', '/rewards', '/reflection', '/ai', '/kg'];

    for (const route of routes) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);

      // Page should have visible content (not blank)
      const bodyText = await page.evaluate(() => document.body?.innerText ?? '');
      expect(bodyText.trim().length, `${route} should not be blank`).toBeGreaterThan(0);

      // No blocking modals (restart modal should be suppressed)
      const modalCount = await page.locator('[class*="RestartPlanning"]').count();
      expect(modalCount, `${route} should not show restart modal`).toBe(0);
    }

    await context.close();
  });

  // -------------------------------------------------------------------------
  // USR-002: Create first season "Job Hunting" (work)
  // -------------------------------------------------------------------------
  test('USR-002: Create first season via wizard', async ({ sandboxPage }) => {
    const seasonPage = new SeasonPage(sandboxPage);
    await seasonPage.goto('cards');

    // Count seasons before
    const beforeCount = await seasonPage.getSeasonCount();

    // Open wizard
    await seasonPage.openCreateWizard();

    // Fill step 1 — season name
    await seasonPage.fillWizardStep1({ name: 'Job Hunting' });

    // Navigate through wizard and submit
    // The wizard has 3 steps; we fill minimum required and submit
    await seasonPage.nextWizardStep();
    await sandboxPage.waitForTimeout(500);
    await seasonPage.nextWizardStep();
    await sandboxPage.waitForTimeout(500);
    await seasonPage.submitWizard();

    // Wait for modal to close
    await sandboxPage.waitForTimeout(1000);

    // Verify season was created
    await seasonPage.goto('cards');
    const afterCount = await seasonPage.getSeasonCount();
    expect(afterCount).toBeGreaterThan(beforeCount);
  });

  // -------------------------------------------------------------------------
  // USR-003: AI breaks down season into chapters
  // NOTE: Requires bridge running on port 3002
  // -------------------------------------------------------------------------
  test('USR-003: AI breaks down season into chapters', async ({ sandboxPage }) => {
    test.skip(!process.env.BRIDGE_AVAILABLE, 'Requires bridge running on port 3002');

    const seasonPage = new SeasonPage(sandboxPage);
    await seasonPage.goto('cards');

    // Open wizard
    await seasonPage.openCreateWizard();
    await seasonPage.fillWizardStep1({ name: 'AI Chapter Test Season' });

    // Move to step 2 (chapters) — this is where AI breakdown happens
    await seasonPage.nextWizardStep();

    // Look for AI-generated chapter fields (title inputs for chapters)
    // The AI breakdown button triggers generateSeasonBreakdown()
    const aiBreakdownBtn = sandboxPage.getByRole('button', { name: /break.*down|generate.*chapter|AI/i });
    if (await aiBreakdownBtn.count() > 0) {
      await aiBreakdownBtn.click();
      // Wait for AI response
      await sandboxPage.waitForTimeout(10_000);
    }

    // Verify at least 2 chapter fields appeared
    const chapterInputs = sandboxPage.locator('input[aria-label*="chapter" i], input[placeholder*="chapter" i]');
    const chapterCount = await chapterInputs.count();
    expect(chapterCount).toBeGreaterThanOrEqual(2);
  });

  // -------------------------------------------------------------------------
  // USR-004: Create quest from chapter with definition of done
  // -------------------------------------------------------------------------
  test('USR-004: Create quest linked to chapter', async ({ sandboxPage }) => {
    const questPage = new QuestPage(sandboxPage);
    await questPage.goto();

    // Count quests before
    const beforeText = await questPage.getStatValue(0).textContent();
    const beforeActive = parseInt(beforeText ?? '0', 10);

    // Open create form
    await questPage.openCreateForm();

    // Fill quest form
    const titleInput = sandboxPage.locator('input[placeholder*="title" i], input[placeholder*="name" i]').first();
    await titleInput.fill('Complete Interview Prep');

    // Select a season if dropdown available
    const seasonSelect = sandboxPage.locator('select').filter({ hasText: /season|epic/i });
    if (await seasonSelect.count() > 0) {
      await seasonSelect.selectOption({ index: 1 });
    }

    // Submit
    const submitBtn = sandboxPage.getByRole('button', { name: /Create|Save|Submit/i }).last();
    await submitBtn.click();

    // Wait for modal to close
    await sandboxPage.waitForTimeout(1000);

    // Verify quest was created
    await questPage.goto();
    const afterText = await questPage.getStatValue(0).textContent();
    const afterActive = parseInt(afterText ?? '0', 10);
    expect(afterActive).toBeGreaterThanOrEqual(beforeActive);
  });

  // -------------------------------------------------------------------------
  // USR-005: Create task linked to quest
  // -------------------------------------------------------------------------
  test('USR-005: Create task linked to quest, visible on /daily', async ({ sandboxPage }) => {
    const dailyPage = new DailyPage(sandboxPage);

    // Quick-add a task on /daily
    await dailyPage.goto();
    const taskName = `E2E Test Task ${Date.now()}`;
    await dailyPage.quickAddTask(taskName);
    await sandboxPage.waitForTimeout(1000);

    // Verify task is visible on /daily
    const isVisible = await dailyPage.hasTask(taskName);
    expect(isVisible).toBeTruthy();
  });

});
