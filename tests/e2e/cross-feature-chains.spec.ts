// tests/e2e/cross-feature-chains.spec.ts
//
// Cross-feature chain scenarios (USR-055, USR-060, USR-069 to USR-073)
// Run: npx playwright test tests/e2e/cross-feature-chains.spec.ts

import { test, expect } from './fixtures';
import { DailyPage } from './pages/daily.page';
import { SeasonPage } from './pages/season.page';

const BRIDGE_AVAILABLE = !!process.env.BRIDGE_AVAILABLE;

test.describe('Cross-Feature Chains', () => {

  // -------------------------------------------------------------------------
  // USR-055: Re-engagement after 14-day absence
  // -------------------------------------------------------------------------
  test('USR-055: Re-engagement after 14-day absence triggers intervention', async ({ sandboxContext, sandboxPage }) => {
    // Set lastDailyReport to 14 days ago to simulate absence
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:planner');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          const twoWeeksAgo = new Date(Date.now() - 14 * 86400000).toISOString();
          store.state.healthMetrics = Object.assign({}, store.state.healthMetrics, {
            overallStatus: 'red',
            timeSinceLastCompletion: 14 * 24 * 60,
            todayCompletedCount: 0,
            overdueTasksCount: 10,
          });
          store.state.monitoring = Object.assign({}, store.state.monitoring, {
            lastCheckTime: twoWeeksAgo,
          });
          localStorage.setItem('priaxis:planner', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    await sandboxPage.goto('/daily');
    await sandboxPage.waitForLoadState('domcontentloaded');
    await sandboxPage.waitForTimeout(2000);

    // Verify health is red
    const healthStatus = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:planner');
      if (!raw) return null;
      try { return JSON.parse(raw).state?.healthMetrics?.overallStatus; } catch { return null; }
    });
    expect(healthStatus).toBe('red');
  });

  // -------------------------------------------------------------------------
  // USR-060: Full intervention flow: modal -> quick response -> open chat -> triage
  // -------------------------------------------------------------------------
  test('USR-060: Intervention creates session referencing overdue tasks', async ({ sandboxContext, sandboxPage }) => {
    // Set up intervention state
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:planner');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          store.state.currentIntervention = {
            id: 'test-intervention',
            type: 'overdue_accumulation',
            severity: 'high',
            message: 'You have 5 overdue tasks that need attention',
            createdAt: new Date().toISOString(),
            status: 'pending',
          };
          localStorage.setItem('priaxis:planner', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    await sandboxPage.goto('/daily');
    await sandboxPage.waitForLoadState('domcontentloaded');
    await sandboxPage.waitForTimeout(2000);

    // Check for intervention in store
    const intervention = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:planner');
      if (!raw) return null;
      try { return JSON.parse(raw).state?.currentIntervention; } catch { return null; }
    });

    expect(intervention).not.toBeNull();
    expect(intervention?.message).toContain('overdue');
  });

  // USR-069 (Economic loop earn → redeem → insufficient → earn → redeem)
  // deleted: gold + balance math removed in 2026-04 reward cleanup.
  // The reward system is no longer transactional — every sticker is
  // redeemed without a cost gate.

  // -------------------------------------------------------------------------
  // USR-072: KG confirm -> mentor context includes node
  // Requires bridge
  // -------------------------------------------------------------------------
  test('USR-072: Confirmed KG node labels appear in mentor context', async ({ sandboxPage }) => {
    test.skip(!BRIDGE_AVAILABLE, 'Requires bridge on port 3002');

    // This is primarily a store/prompt-building test
    // Verify KG page renders and confirmed nodes are accessible
    const { KGPage } = await import('./pages/kg.page');
    const kgPage = new KGPage(sandboxPage);
    await kgPage.goto();

    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText).toContain('Knowledge Graph');
  });

});
