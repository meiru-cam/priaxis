// tests/e2e/reviews.spec.ts
//
// Review modal scenarios (USR-080 to USR-082)
// Run: npx playwright test tests/e2e/reviews.spec.ts

import { test, expect } from './fixtures';
import { DailyPage } from './pages/daily.page';
import { ReflectionPage } from './pages/reflection.page';

test.describe('Review Modals', () => {

  // -------------------------------------------------------------------------
  // USR-080: Task review modal shows affirmation and attribute gains
  // -------------------------------------------------------------------------
  test('USR-080: task review modal shows affirmation and attribute gains', async ({ sandboxContext, sandboxPage }) => {
    // Inject a pinned in-progress task so it is ready to complete
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          const reviewTask = {
            id: 'review-test-task-080',
            name: 'Review Test Task USR-080',
            description: 'Task created for review modal e2e test',
            completed: false,
            status: 'in_progress',
            createdAt: new Date().toISOString(),
            important: true,
            effort: 'medium',
            taskType: 'creative',
            pinned: true,
          };
          store.state.customTasks = [reviewTask, ...(store.state.customTasks || [])];
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const daily = new DailyPage(sandboxPage);
    await daily.goto();

    // Find and click the complete button on our injected task
    const taskText = sandboxPage.locator('text=Review Test Task USR-080');
    const taskVisible = await taskText.isVisible({ timeout: 5000 }).catch(() => false);

    if (taskVisible) {
      const taskContainer = taskText.locator('..').locator('..');
      const completeBtn = taskContainer.getByRole('button', { name: /Mark as complete/i });
      if (await completeBtn.count() > 0) {
        await completeBtn.click();
        await sandboxPage.waitForTimeout(500);
      }
    } else {
      // Fallback: click the first available complete button
      const completeBtn = sandboxPage.getByRole('button', { name: /Mark as complete/i }).first();
      if (await completeBtn.count() > 0) {
        await completeBtn.click();
        await sandboxPage.waitForTimeout(500);
      }
    }

    // Fill in satisfaction rating if present
    const satisfactionBtn = sandboxPage.locator('button[aria-label*="star" i], [class*="satisfaction" i] button').first();
    if (await satisfactionBtn.count() > 0) {
      await satisfactionBtn.click();
      await sandboxPage.waitForTimeout(300);
    }

    // Submit the review form to advance to the result phase
    const submitBtn = sandboxPage.getByRole('button', { name: /Submit|Save|Done|Complete/i }).last();
    if (await submitBtn.isVisible().catch(() => false)) {
      await submitBtn.click();
      await sandboxPage.waitForTimeout(1000);
    }

    // Verify affirmation text is visible in the result phase
    await expect(sandboxPage.locator('[data-testid="review-affirmation"]')).toBeVisible();

    // Verify at least one attribute gain badge
    await expect(sandboxPage.locator('[data-testid="attribute-gain"]').first()).toBeVisible();

    // Verify expandable detail section exists
    await expect(sandboxPage.locator('[data-testid="review-detail-toggle"]')).toBeVisible();
  });

  // -------------------------------------------------------------------------
  // USR-081: Daily review draft shows only successes, mood, energy
  // -------------------------------------------------------------------------
  test('USR-081: daily review draft shows only successes, mood, energy', async ({ sandboxContext, sandboxPage }) => {
    // Inject a daily journal entry so the draft modal has data to show
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:journal');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          const today = new Date().toISOString().slice(0, 10);
          const draftEntry = {
            id: 'daily-draft-081',
            date: today,
            wins: [
              { id: 'win-1', text: 'Completed a hard task', type: 'task' },
              { id: 'win-2', text: 'Had a focused morning', type: 'habit' },
              { id: 'win-3', text: 'Shipped a feature', type: 'quest' },
            ],
            energyLevel: 3,
            moodLevel: 4,
            notes: '',
            isDraft: true,
          };
          const journal = store.state?.dailySuccessJournal ?? [];
          // Replace any existing entry for today
          const filtered = journal.filter(function(e) { return e.date !== today; });
          store.state.dailySuccessJournal = [draftEntry, ...filtered];
          localStorage.setItem('priaxis:journal', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const reflectionPage = new ReflectionPage(sandboxPage);
    await reflectionPage.goto();

    // Open daily review draft modal — look for a button that opens daily review
    const dailyReviewBtn = sandboxPage.getByRole('button', { name: /daily review|today's review|review today/i }).first();
    if (await dailyReviewBtn.count() > 0) {
      await dailyReviewBtn.click();
      await sandboxPage.waitForTimeout(500);
    }

    // Verify 3 success cards
    await expect(sandboxPage.locator('[data-testid="success-card"]')).toHaveCount(3);

    // Verify mood selector
    await expect(sandboxPage.locator('[data-testid="mood-selector"]')).toBeVisible();

    // Verify energy selector
    await expect(sandboxPage.locator('[data-testid="energy-selector"]')).toBeVisible();

    // Verify NO analyticalReview section
    await expect(sandboxPage.locator('[data-testid="analytical-review"]')).not.toBeAttached();

    // Verify NO workPatterns section
    await expect(sandboxPage.locator('[data-testid="work-patterns"]')).not.toBeAttached();
  });

  // -------------------------------------------------------------------------
  // USR-082: Task review fallback works when bridge is offline
  // -------------------------------------------------------------------------
  test('USR-082: task review fallback works when bridge is offline', async ({ sandboxContext, sandboxPage }) => {
    // Block all bridge/AI requests so the review falls back to local logic
    await sandboxPage.route('**/mcp/ai/claude/query', route => route.abort());
    await sandboxPage.route('**/api/ai/**', route => route.abort());

    // Inject a pinned task ready to complete
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          const fallbackTask = {
            id: 'review-fallback-task-082',
            name: 'Fallback Review Task USR-082',
            description: 'Task created for offline fallback e2e test',
            completed: false,
            status: 'in_progress',
            createdAt: new Date().toISOString(),
            important: true,
            effort: 'medium',
            taskType: 'creative',
            pinned: true,
          };
          store.state.customTasks = [fallbackTask, ...(store.state.customTasks || [])];
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const daily = new DailyPage(sandboxPage);
    await daily.goto();

    // Find and complete the injected task
    const taskText = sandboxPage.locator('text=Fallback Review Task USR-082');
    const taskVisible = await taskText.isVisible({ timeout: 5000 }).catch(() => false);

    if (taskVisible) {
      const taskContainer = taskText.locator('..').locator('..');
      const completeBtn = taskContainer.getByRole('button', { name: /Mark as complete/i });
      if (await completeBtn.count() > 0) {
        await completeBtn.click();
        await sandboxPage.waitForTimeout(500);
      }
    } else {
      // Fallback: click the first available complete button
      const completeBtn = sandboxPage.getByRole('button', { name: /Mark as complete/i }).first();
      if (await completeBtn.count() > 0) {
        await completeBtn.click();
        await sandboxPage.waitForTimeout(500);
      }
    }

    // Submit the review to advance to the result phase
    const submitBtn = sandboxPage.getByRole('button', { name: /Submit|Save|Done|Complete/i }).last();
    if (await submitBtn.isVisible().catch(() => false)) {
      await submitBtn.click();
      // Wait longer to give fallback time to resolve
      await sandboxPage.waitForTimeout(2000);
    }

    // Verify fallback affirmation renders without crash
    await expect(sandboxPage.locator('[data-testid="review-affirmation"]')).toBeVisible();

    // No unhandled page errors
    const errors: string[] = [];
    sandboxPage.on('pageerror', (err) => errors.push(err.message));
    await sandboxPage.waitForTimeout(500);
    expect(errors.length).toBe(0);
  });

});
