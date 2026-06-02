// tests/e2e/non-functional.spec.ts
//
// Non-functional scenarios (USR-079 to USR-081)
// Run: npx playwright test tests/e2e/non-functional.spec.ts

import { test, expect } from './fixtures';
import { DailyPage } from './pages/daily.page';

const BRIDGE_AVAILABLE = !!process.env.BRIDGE_AVAILABLE;

test.describe('Non-Functional', () => {

  // -------------------------------------------------------------------------
  // USR-079: 200 tasks + 5 seasons -> /daily page load < 3s
  // -------------------------------------------------------------------------
  test('USR-079: /daily loads within 3 seconds with large dataset', async ({ sandboxContext, sandboxPage }) => {
    // Inject 200 tasks and 5 seasons
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;

          // Generate 200 tasks
          const tasks = [];
          for (let i = 0; i < 200; i++) {
            tasks.push({
              id: 'perf-task-' + i,
              name: 'Performance Test Task ' + (i + 1),
              description: 'Task for performance testing',
              completed: i < 50, // 50 completed, 150 pending
              status: i < 50 ? 'completed' : (i < 100 ? 'in_progress' : 'todo'),
              createdAt: new Date(Date.now() - i * 3600000).toISOString(),
              completedAt: i < 50 ? new Date(Date.now() - i * 1800000).toISOString() : undefined,
              important: i % 3 === 0,
              effort: ['quick', 'medium', 'long'][i % 3],
              taskType: ['creative', 'tax', 'maintenance'][i % 3],
              pinned: false,
            });
          }
          store.state.customTasks = tasks;

          // Generate 5 seasons
          const seasons = [];
          for (let i = 0; i < 5; i++) {
            seasons.push({
              id: 'perf-season-' + i,
              name: 'Performance Season ' + (i + 1),
              description: 'Season for performance testing',
              category: ['work', 'health', 'hobby', 'study', 'life'][i],
              startDate: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
              endDate: new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10),
              status: 'active',
              level: i + 1,
              experience: i * 100,
              createdAt: new Date().toISOString(),
              important: true,
              chapters: [
                {
                  id: 'perf-chap-' + i,
                  title: 'Chapter ' + (i + 1),
                  order: 1,
                  progress: i * 20,
                  status: 'active',
                  linkedQuests: [],
                },
              ],
            });
          }
          store.state.activeSeasons = seasons;

          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    // Measure page load time
    const startTime = Date.now();

    const daily = new DailyPage(sandboxPage);
    await daily.goto();

    // Wait for first contentful paint (page title visible)
    await daily.pageTitle.waitFor({ state: 'visible', timeout: 10_000 });

    const loadTime = Date.now() - startTime;

    // First contentful paint should be under 3 seconds
    expect(loadTime).toBeLessThan(3000);

    // Verify content actually loaded
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText.length).toBeGreaterThan(0);
  });

  // -------------------------------------------------------------------------
  // USR-080: AI chat latency — simple message < 5s round-trip
  // Requires bridge
  // -------------------------------------------------------------------------
  test('USR-080: AI chat responds within 5 seconds for simple message', async ({ sandboxPage }) => {
    test.skip(!BRIDGE_AVAILABLE, 'Requires bridge on port 3002');

    const { CouncilPage } = await import('./pages/council.page');
    const council = new CouncilPage(sandboxPage);
    await council.goto();
    await council.createNewSession();

    const startTime = Date.now();
    await council.sendMessage('Hello');
    await council.waitForResponse(10_000);
    const elapsed = Date.now() - startTime;

    // Simple message should respond within 5 seconds
    expect(elapsed).toBeLessThan(5000);

    // Verify response was received
    const messageCount = await council.getMessageCount();
    expect(messageCount).toBeGreaterThanOrEqual(2);
  });

  // -------------------------------------------------------------------------
  // USR-081: Browser close -> reopen -> localStorage intact
  // -------------------------------------------------------------------------
  test('USR-081: All localStorage keys parse as valid JSON after reload', async ({ sandboxPage }) => {
    await sandboxPage.goto('/daily');
    await sandboxPage.waitForLoadState('domcontentloaded');
    await sandboxPage.waitForTimeout(2000);

    // Read all store keys
    const storeKeys = [
      'priaxis:game',
      'priaxis:planner',
      'priaxis:ui',
      'earth-online-chat-storage-v3',
      'priaxis:pomodoro',
      'priaxis:journal',
    ];

    const dataBefore = await sandboxPage.evaluate((keys: string[]) => {
      const result: Record<string, boolean> = {};
      for (const key of keys) {
        const raw = localStorage.getItem(key);
        if (!raw) {
          result[key] = true; // Key not present is OK
          continue;
        }
        try {
          JSON.parse(raw);
          result[key] = true; // Valid JSON
        } catch {
          result[key] = false; // Invalid JSON (truncated?)
        }
      }
      return result;
    }, storeKeys);

    // All keys should parse as valid JSON
    for (const [key, valid] of Object.entries(dataBefore)) {
      expect(valid, `${key} should contain valid JSON`).toBeTruthy();
    }

    // Reload page
    await sandboxPage.reload();
    await sandboxPage.waitForLoadState('domcontentloaded');
    await sandboxPage.waitForTimeout(2000);

    // Verify all keys still parse as valid JSON after reload
    const dataAfter = await sandboxPage.evaluate((keys: string[]) => {
      const result: Record<string, boolean> = {};
      for (const key of keys) {
        const raw = localStorage.getItem(key);
        if (!raw) {
          result[key] = true;
          continue;
        }
        try {
          JSON.parse(raw);
          result[key] = true;
        } catch {
          result[key] = false;
        }
      }
      return result;
    }, storeKeys);

    for (const [key, valid] of Object.entries(dataAfter)) {
      expect(valid, `${key} should still be valid JSON after reload`).toBeTruthy();
    }
  });

});
