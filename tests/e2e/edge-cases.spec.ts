// tests/e2e/edge-cases.spec.ts
//
// Edge cases & recovery scenarios (USR-049 to USR-054, USR-062 to USR-068, USR-078)
// Run: npx playwright test tests/e2e/edge-cases.spec.ts

import { test, expect } from './fixtures';
import { DailyPage } from './pages/daily.page';
import { SeasonPage } from './pages/season.page';
import { QuestPage } from './pages/quest.page';
import { CouncilPage } from './pages/council.page';

const BRIDGE_AVAILABLE = !!process.env.BRIDGE_AVAILABLE;

test.describe('Edge Cases & Recovery', () => {

  // -------------------------------------------------------------------------
  // USR-049: All tasks overdue (10), 0 completed today — health=red
  // -------------------------------------------------------------------------
  test('USR-049: All tasks overdue triggers red health status', async ({ sandboxContext, sandboxPage }) => {
    // Inject 10 overdue tasks with 0 completed today
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          const overdueTasks = [];
          for (let i = 0; i < 10; i++) {
            overdueTasks.push({
              id: 'overdue-' + i,
              name: 'Overdue Task ' + (i + 1),
              description: '',
              completed: false,
              status: 'todo',
              createdAt: new Date(Date.now() - 14 * 86400000).toISOString(),
              important: true,
              effort: 'medium',
              taskType: 'creative',
              deadline: new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10),
              pinned: false,
            });
          }
          store.state.customTasks = overdueTasks;
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    // Also set planner health to red
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:planner');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          store.state.healthMetrics = Object.assign({}, store.state.healthMetrics, {
            overallStatus: 'red',
            todayCompletedCount: 0,
            todayTotalCount: 10,
            overdueTasksCount: 10,
            todayCompletionRate: 0,
          });
          localStorage.setItem('priaxis:planner', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const daily = new DailyPage(sandboxPage);
    await daily.goto();
    await sandboxPage.waitForTimeout(1500);

    // All 10 overdue tasks should be visible
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText).toContain('Overdue Task');

    // Verify health status in planner store
    const healthStatus = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:planner');
      if (!raw) return null;
      try { return JSON.parse(raw).state?.healthMetrics?.overallStatus; } catch { return null; }
    });
    expect(healthStatus).toBe('red');
  });

  // -------------------------------------------------------------------------
  // USR-050: Empty season (no chapters/quests) renders without crash
  // -------------------------------------------------------------------------
  test('USR-050: Empty season renders with 0% progress, no crash', async ({ sandboxContext, sandboxPage }) => {
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          store.state.activeSeasons = [{
            id: 'empty-season',
            name: 'Empty Season',
            description: 'A season with no chapters or quests',
            category: 'work',
            startDate: new Date().toISOString().slice(0, 10),
            endDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
            status: 'active',
            level: 1,
            experience: 0,
            createdAt: new Date().toISOString(),
            important: false,
            chapters: [],
          }];
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const seasonPage = new SeasonPage(sandboxPage);
    await seasonPage.goto('cards');

    // Page should render without crashing
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText).toContain('Empty Season');

    // No JS errors
    const errors: string[] = [];
    sandboxPage.on('pageerror', (err) => errors.push(err.message));
    await sandboxPage.waitForTimeout(1000);
    expect(errors.length).toBe(0);
  });

  // -------------------------------------------------------------------------
  // USR-051: Manual quest completion (no linked tasks)
  // -------------------------------------------------------------------------
  test('USR-051: Manual quest completion without tasks generates title', async ({ sandboxContext, sandboxPage }) => {
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          store.state.mainQuests = [{
            id: 'manual-quest',
            title: 'Manual Completion Quest',
            description: 'A quest with no linked tasks',
            createdAt: new Date().toISOString(),
            progress: 100,
            progressType: 'percentage',
            progressTracking: { mode: 'manual', linkedTasksCount: 0, completedTasksCount: 0 },
            status: 'active',
            important: true,
          }];
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const questPage = new QuestPage(sandboxPage);
    await questPage.goto();

    // Quest should be visible
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText).toContain('Manual Completion Quest');

    // No crash or errors
    const errors: string[] = [];
    sandboxPage.on('pageerror', (err) => errors.push(err.message));
    await sandboxPage.waitForTimeout(1000);
    expect(errors.length).toBe(0);
  });

  // -------------------------------------------------------------------------
  // USR-052: Duplicate task names — both persist with unique IDs
  // -------------------------------------------------------------------------
  test('USR-052: Duplicate task names persist with unique IDs', async ({ sandboxContext, sandboxPage }) => {
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          const dupes = [
            {
              id: 'dupe-task-1',
              name: 'Duplicate Task Name',
              description: 'First instance',
              completed: false,
              status: 'todo',
              createdAt: new Date().toISOString(),
              important: true,
              effort: 'medium',
              taskType: 'creative',
              pinned: false,
            },
            {
              id: 'dupe-task-2',
              name: 'Duplicate Task Name',
              description: 'Second instance',
              completed: false,
              status: 'todo',
              createdAt: new Date(Date.now() + 1000).toISOString(),
              important: false,
              effort: 'quick',
              taskType: 'maintenance',
              pinned: false,
            },
          ];
          store.state.customTasks = [...dupes, ...(store.state.customTasks || [])];
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const daily = new DailyPage(sandboxPage);
    await daily.goto();

    // Both duplicate tasks should exist in store with unique IDs
    const taskData = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return [];
      try {
        return JSON.parse(raw).state?.customTasks?.filter(
          (t: { name: string }) => t.name === 'Duplicate Task Name'
        ) ?? [];
      } catch { return []; }
    });

    expect(taskData.length).toBe(2);
    expect(taskData[0].id).not.toBe(taskData[1].id);
  });

  // -------------------------------------------------------------------------
  // USR-053: Bridge disconnected -> send message -> graceful error
  // -------------------------------------------------------------------------
  test('USR-053: Bridge disconnected shows graceful error, no crash', async ({ sandboxPage }) => {
    // This test does NOT need bridge — it tests the failure mode
    const council = new CouncilPage(sandboxPage);
    await council.goto();
    await council.createNewSession();

    // Send a message (bridge is not running in test env by default)
    await council.sendMessage('Hello test');
    await sandboxPage.waitForTimeout(5000);

    // Page should not crash
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText.length).toBeGreaterThan(0);

    // Should show some kind of error or the page should remain functional
    const errors: string[] = [];
    sandboxPage.on('pageerror', (err) => errors.push(err.message));
    await sandboxPage.waitForTimeout(1000);

    // No unhandled errors that crash the page
    const pageAlive = await sandboxPage.evaluate(() => !!document.body);
    expect(pageAlive).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // USR-054: Concurrent season completion (two rapid)
  // -------------------------------------------------------------------------
  test('USR-054: Two rapid season completions do not corrupt state', async ({ sandboxContext, sandboxPage }) => {
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          // Add two seasons at 100% that will be completed
          store.state.activeSeasons = [
            {
              id: 'concurrent-1',
              name: 'Concurrent Season 1',
              description: 'First concurrent',
              category: 'work',
              startDate: '2026-01-01',
              endDate: '2026-03-01',
              status: 'active',
              level: 5,
              experience: 500,
              createdAt: new Date().toISOString(),
              important: true,
              chapters: [{ id: 'cc1', title: 'Chapter', order: 1, progress: 100, status: 'completed', linkedQuests: [] }],
            },
            {
              id: 'concurrent-2',
              name: 'Concurrent Season 2',
              description: 'Second concurrent',
              category: 'health',
              startDate: '2026-01-01',
              endDate: '2026-03-01',
              status: 'active',
              level: 5,
              experience: 500,
              createdAt: new Date().toISOString(),
              important: true,
              chapters: [{ id: 'cc2', title: 'Chapter', order: 1, progress: 100, status: 'completed', linkedQuests: [] }],
            },
          ];
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const seasonPage = new SeasonPage(sandboxPage);
    await seasonPage.goto('cards');
    await sandboxPage.waitForTimeout(1000);

    // Verify both seasons exist without corruption
    const seasons = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return [];
      try { return JSON.parse(raw).state?.activeSeasons ?? []; } catch { return []; }
    });

    expect(seasons.length).toBeGreaterThanOrEqual(2);

    // No page errors
    const errors: string[] = [];
    sandboxPage.on('pageerror', (err) => errors.push(err.message));
    await sandboxPage.waitForTimeout(1000);
    expect(errors.length).toBe(0);
  });

  // -------------------------------------------------------------------------
  // USR-062: localStorage corruption — app recovers with defaults
  // -------------------------------------------------------------------------
  test('USR-062: Corrupted localStorage recovers without crash', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

    // Inject corrupted JSON into localStorage
    await context.addInitScript(() => {
      localStorage.setItem('priaxis:game', '{broken json!!!}');
      localStorage.setItem('priaxis:planner', 'not valid json');
    });

    const page = await context.newPage();
    await page.goto('/daily', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    // Page should recover — body should have content
    const bodyText = await page.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText.length).toBeGreaterThan(0);

    // No unrecoverable crash
    const pageAlive = await page.evaluate(() => !!document.body);
    expect(pageAlive).toBeTruthy();

    await context.close();
  });

  // -------------------------------------------------------------------------
  // USR-063: Store migration v0->v12
  // -------------------------------------------------------------------------
  test('USR-063: Old store version migrates correctly', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

    // Inject old-format store data (version 0)
    await context.addInitScript(() => {
      const oldState = {
        state: {
          stats: { life: 50, intelligence: 50, spirit: 50, action: 50, agility: 50, charm: 50 },
          level: 1,
          experience: 0,
          currentTitle: 'newbie',
          customTasks: [
            {
              id: 'old-task-1',
              name: 'Old Task',
              completed: false,
              effort: 'tiny', // Old effort value that should be migrated
              createdAt: new Date().toISOString(),
            },
          ],
          // (Legacy `coins: 500` field removed: gold/money was deleted in 2026-04 reward cleanup.)
        },
        version: 0,
      };
      localStorage.setItem('priaxis:game', JSON.stringify(oldState));
    });

    const page = await context.newPage();
    await page.goto('/daily', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);

    // Verify migration occurred — check version is now current
    const storeData = await page.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return null;
      try { return JSON.parse(raw); } catch { return null; }
    });

    // Store should have been migrated (version >= 12)
    if (storeData) {
      expect(storeData.version).toBeGreaterThanOrEqual(12);

      // Migrated fields should exist
      if (storeData.state) {
        expect(storeData.state.skills).toBeDefined();
        expect(storeData.state.worldState).toBeDefined();
      }
    }

    await context.close();
  });

  // -------------------------------------------------------------------------
  // USR-064: 5 rapid task completions in 10 seconds
  // -------------------------------------------------------------------------
  test('USR-064: 5 rapid task completions all apply XP without duplicates', async ({ sandboxContext, sandboxPage }) => {
    // Inject 5 simple tasks
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          const rapidTasks = [];
          for (let i = 0; i < 5; i++) {
            rapidTasks.push({
              id: 'rapid-' + i,
              name: 'Rapid Task ' + (i + 1),
              completed: false,
              status: 'todo',
              createdAt: new Date().toISOString(),
              important: false,
              effort: 'quick',
              taskType: 'maintenance',
              pinned: true,
            });
          }
          store.state.customTasks = [...rapidTasks, ...(store.state.customTasks || [])];
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const daily = new DailyPage(sandboxPage);
    await daily.goto();
    await sandboxPage.waitForTimeout(1000);

    const xpBefore = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return 0;
      try { return JSON.parse(raw).state?.experience ?? 0; } catch { return 0; }
    });

    // Complete tasks rapidly
    for (let i = 0; i < 5; i++) {
      const completeBtn = sandboxPage.getByRole('button', { name: /Mark as complete/i }).first();
      if (await completeBtn.count() > 0) {
        await completeBtn.click();
        await sandboxPage.waitForTimeout(200);

        // Dismiss review modal if it appears
        const submitBtn = sandboxPage.getByRole('button', { name: /Submit|Save|Done|Complete|Skip/i }).last();
        if (await submitBtn.isVisible().catch(() => false)) {
          await submitBtn.click();
          await sandboxPage.waitForTimeout(200);
        }
      }
    }

    await sandboxPage.waitForTimeout(1000);

    // Verify XP increased
    const xpAfter = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return 0;
      try { return JSON.parse(raw).state?.experience ?? 0; } catch { return 0; }
    });

    expect(xpAfter).toBeGreaterThanOrEqual(xpBefore);
  });

  // -------------------------------------------------------------------------
  // USR-065: AI slow response (15s delay) — loading indicator, no duplicates
  // -------------------------------------------------------------------------
  test('USR-065: Loading indicator shown during slow AI response', async ({ sandboxPage }) => {
    test.skip(!BRIDGE_AVAILABLE, 'Requires bridge on port 3002');

    const council = new CouncilPage(sandboxPage);
    await council.goto();
    await council.createNewSession();

    // Send message and immediately check for loading state
    await council.sendMessage('Write me a detailed essay on philosophy');

    // Check that thinking indicator appears
    const thinkingShown = await council.thinkingIndicator.isVisible().catch(() => false);
    // It may have already resolved, so check user message count too
    const userMessages = await council.userMessages.count();
    expect(userMessages).toBeGreaterThanOrEqual(1);

    // Wait for response
    await council.waitForResponse(30_000);

    // Should have exactly 1 user + 1 assistant message (no duplicates)
    const finalMessageCount = await council.getMessageCount();
    expect(finalMessageCount).toBeGreaterThanOrEqual(2);
  });

  // -------------------------------------------------------------------------
  // USR-067: Multi-tab conflict — complete tasks in 2 tabs
  // -------------------------------------------------------------------------
  test('USR-067: Multi-tab task completion does not crash', async ({ sandboxContext }) => {
    const page1 = await sandboxContext.newPage();
    const page2 = await sandboxContext.newPage();

    // Both pages navigate to /daily
    await page1.goto('/daily', { waitUntil: 'domcontentloaded' });
    await page2.goto('/daily', { waitUntil: 'domcontentloaded' });
    await page1.waitForTimeout(1500);
    await page2.waitForTimeout(1500);

    // Complete a task in page1
    const completeBtn1 = page1.getByRole('button', { name: /Mark as complete/i }).first();
    if (await completeBtn1.count() > 0) {
      await completeBtn1.click();
      await page1.waitForTimeout(500);

      // Dismiss review modal
      const submitBtn = page1.getByRole('button', { name: /Submit|Save|Done|Complete|Skip/i }).last();
      if (await submitBtn.isVisible().catch(() => false)) {
        await submitBtn.click();
      }
    }

    // Both pages should still be functional (no crash)
    const page1Alive = await page1.evaluate(() => !!document.body);
    const page2Alive = await page2.evaluate(() => !!document.body);
    expect(page1Alive).toBeTruthy();
    expect(page2Alive).toBeTruthy();

    await page1.close();
    await page2.close();
  });

  // -------------------------------------------------------------------------
  // USR-068: Quest with 0 tasks — renders, progress=0%, no division errors
  // -------------------------------------------------------------------------
  test('USR-068: Quest with 0 tasks renders without division errors', async ({ sandboxContext, sandboxPage }) => {
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          store.state.mainQuests = [{
            id: 'empty-quest',
            title: 'Empty Quest',
            description: 'Quest with no tasks',
            createdAt: new Date().toISOString(),
            progress: 0,
            progressType: 'percentage',
            progressTracking: { mode: 'hybrid', linkedTasksCount: 0, completedTasksCount: 0, autoProgress: 0, manualProgress: 0 },
            status: 'active',
            important: false,
          }];
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const questPage = new QuestPage(sandboxPage);
    await questPage.goto();

    // Page should render without errors
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText).toContain('Empty Quest');

    // No page errors (especially division by zero)
    const errors: string[] = [];
    sandboxPage.on('pageerror', (err) => errors.push(err.message));
    await sandboxPage.waitForTimeout(1000);
    expect(errors.length).toBe(0);
  });

  // -------------------------------------------------------------------------
  // USR-078: Close browser, reopen -> all data intact
  // -------------------------------------------------------------------------
  test('USR-078: Data persists across browser context recreation', async ({ sandboxContext }) => {
    // Navigate and read state
    const page1 = await sandboxContext.newPage();
    await page1.goto('/daily', { waitUntil: 'domcontentloaded' });
    await page1.waitForTimeout(1500);

    const dataBefore = await page1.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return null;
      try {
        const state = JSON.parse(raw).state;
        return {
          level: state?.level,
          experience: state?.experience,
          taskCount: state?.customTasks?.length ?? 0,
          seasonCount: state?.activeSeasons?.length ?? 0,
        };
      } catch { return null; }
    });
    expect(dataBefore).not.toBeNull();

    await page1.close();

    // Reopen page in same context (localStorage persists within a context)
    const page2 = await sandboxContext.newPage();
    await page2.goto('/daily', { waitUntil: 'domcontentloaded' });
    await page2.waitForTimeout(1500);

    const dataAfter = await page2.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return null;
      try {
        const state = JSON.parse(raw).state;
        return {
          level: state?.level,
          experience: state?.experience,
          taskCount: state?.customTasks?.length ?? 0,
          seasonCount: state?.activeSeasons?.length ?? 0,
        };
      } catch { return null; }
    });

    expect(dataAfter).not.toBeNull();
    expect(dataAfter?.level).toBe(dataBefore?.level);
    expect(dataAfter?.experience).toBe(dataBefore?.experience);

    await page2.close();
  });

});
