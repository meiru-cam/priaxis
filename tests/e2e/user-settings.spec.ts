// tests/e2e/user-settings.spec.ts
//
// User profile & settings scenarios (USR-045 to USR-048, USR-061, USR-075 to USR-077)
// Run: npx playwright test tests/e2e/user-settings.spec.ts

import { test, expect } from './fixtures';

test.describe('User Profile & Settings', () => {

  // -------------------------------------------------------------------------
  // USR-045: Lore profile — archetype and tone
  // -------------------------------------------------------------------------
  test('USR-045: Lore profile archetype and tone are persisted', async ({ sandboxPage }) => {
    await sandboxPage.goto('/daily');
    await sandboxPage.waitForLoadState('domcontentloaded');

    const loreProfile = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return null;
      try { return JSON.parse(raw).state?.loreProfile; } catch { return null; }
    });

    expect(loreProfile).not.toBeNull();
    // Sandbox sets archetype to 'Builder' and tone to 'grounded'
    expect(loreProfile?.playerArchetype).toBeTruthy();
    expect(loreProfile?.preferredTone).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // USR-046: Task cost mapping — effort levels map to energy/time costs
  // -------------------------------------------------------------------------
  test('USR-046: Task effort maps to correct energy and time costs', async ({ sandboxPage }) => {
    await sandboxPage.goto('/daily');
    await sandboxPage.waitForLoadState('domcontentloaded');

    // Verify tasks in store have estimatedCosts matching effort level
    const taskData = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return [];
      try { return JSON.parse(raw).state?.customTasks ?? []; } catch { return []; }
    });

    // Find a long effort task
    const longTask = taskData.find((t: { effort: string }) => t.effort === 'long');
    if (longTask) {
      expect(longTask.estimatedCosts.energy).toBe(60);
      expect(longTask.estimatedCosts.time).toBe(120);
    }

    // Find a quick effort task
    const quickTask = taskData.find((t: { effort: string }) => t.effort === 'quick');
    if (quickTask) {
      expect(quickTask.estimatedCosts.energy).toBe(20);
      expect(quickTask.estimatedCosts.time).toBe(30);
    }
  });

  // USR-047 (Reward pricing) deleted: gold + verb pricing removed in 2026-04
  // reward cleanup. See docs/superpowers/plans/2026-04-12-priaxis-reward-system-cleanup.md

  // -------------------------------------------------------------------------
  // USR-048: Progression config — dailySkillXpCap enforced
  // -------------------------------------------------------------------------
  test('USR-048: Progression config has correct dailySkillXpCap', async ({ sandboxPage }) => {
    await sandboxPage.goto('/daily');
    await sandboxPage.waitForLoadState('domcontentloaded');

    const config = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return null;
      try { return JSON.parse(raw).state?.progressionConfig; } catch { return null; }
    });

    expect(config).not.toBeNull();
    expect(config?.periodCaps?.dailySkillXpCap).toBe(200);
    expect(config?.periodCaps?.weeklySkillXpCap).toBe(800);
  });

  // -------------------------------------------------------------------------
  // USR-061: Language and theme switching persists
  // -------------------------------------------------------------------------
  test('USR-061: Language and theme settings persist across reload', async ({ sandboxPage }) => {
    await sandboxPage.goto('/daily');
    await sandboxPage.waitForLoadState('domcontentloaded');

    // Read current UI settings
    const settingsBefore = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:ui');
      if (!raw) return null;
      try { return JSON.parse(raw).state; } catch { return null; }
    });

    expect(settingsBefore).not.toBeNull();
    // Sandbox sets language='en', theme='dark'
    expect(settingsBefore?.language).toBe('en');
    expect(settingsBefore?.theme).toBe('dark');

    // Reload and verify settings persist
    await sandboxPage.reload();
    await sandboxPage.waitForLoadState('domcontentloaded');
    await sandboxPage.waitForTimeout(1000);

    const settingsAfter = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:ui');
      if (!raw) return null;
      try { return JSON.parse(raw).state; } catch { return null; }
    });

    expect(settingsAfter?.language).toBe(settingsBefore?.language);
    expect(settingsAfter?.theme).toBe(settingsBefore?.theme);
  });

  // -------------------------------------------------------------------------
  // USR-075: Belief system — custom beliefs persisted
  // -------------------------------------------------------------------------
  test('USR-075: Belief system persists custom beliefs', async ({ sandboxContext, sandboxPage }) => {
    // Inject custom beliefs
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          store.state.beliefSystem = {
            mode: 'custom',
            profileBeliefs: [
              'Growth comes from consistent effort',
              'Every challenge is a learning opportunity',
              'Balance is key to sustainability',
            ],
          };
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    await sandboxPage.goto('/daily');
    await sandboxPage.waitForLoadState('domcontentloaded');

    const beliefs = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return null;
      try { return JSON.parse(raw).state?.beliefSystem; } catch { return null; }
    });

    expect(beliefs).not.toBeNull();
    expect(beliefs?.profileBeliefs?.length).toBe(3);
    expect(beliefs?.mode).toBe('custom');
  });

  // -------------------------------------------------------------------------
  // USR-076: Category CRUD — add, edit, delete categories
  // -------------------------------------------------------------------------
  test('USR-076: Categories are stored and accessible', async ({ sandboxPage }) => {
    await sandboxPage.goto('/season');
    await sandboxPage.waitForLoadState('domcontentloaded');

    const categories = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return [];
      try { return JSON.parse(raw).state?.categories ?? []; } catch { return []; }
    });

    // Sandbox has 5 categories: work, study, life, health, hobby
    expect(categories.length).toBeGreaterThanOrEqual(5);
    const categoryNames = categories.map((c: { id: string }) => c.id);
    expect(categoryNames).toContain('work');
    expect(categoryNames).toContain('health');
    expect(categoryNames).toContain('hobby');
  });

  // -------------------------------------------------------------------------
  // USR-077: Monitor config — chartRange and alertsEnabled
  // -------------------------------------------------------------------------
  test('USR-077: Monitor config values are persisted correctly', async ({ sandboxPage }) => {
    await sandboxPage.goto('/daily');
    await sandboxPage.waitForLoadState('domcontentloaded');

    const monitor = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return null;
      try { return JSON.parse(raw).state?.monitor; } catch { return null; }
    });

    expect(monitor).not.toBeNull();
    // Sandbox sets chartRange=30, alertsEnabled=true
    expect(monitor?.chartRange).toBe(30);
    expect(monitor?.alertsEnabled).toBe(true);
    expect(monitor?.enabled).toBe(true);
  });

});
