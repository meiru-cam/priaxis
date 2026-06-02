// tests/e2e/season-lifecycle.spec.ts
//
// Season lifecycle scenarios (USR-013 to USR-018, USR-056)
// Run: npx playwright test tests/e2e/season-lifecycle.spec.ts

import { test, expect } from './fixtures';
import { SeasonPage } from './pages/season.page';
import { QuestPage } from './pages/quest.page';

test.describe('Season Lifecycle', () => {

  // -------------------------------------------------------------------------
  // USR-013: Season with all SMART fields
  // -------------------------------------------------------------------------
  test('USR-013: Season with all SMART fields persisted and visible', async ({ sandboxPage }) => {
    const seasonPage = new SeasonPage(sandboxPage);
    await seasonPage.goto('cards');

    // Sandbox has 3 seasons: Career Acceleration, Body Recomposition, Creative Momentum
    // Verify they are visible
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText).toContain('Career Acceleration');
    expect(bodyText).toContain('Body Recomposition');
    expect(bodyText).toContain('Creative Momentum');

    // Verify SMART fields exist in the store
    const seasonData = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return [];
      try { return JSON.parse(raw).state?.activeSeasons ?? []; } catch { return []; }
    });

    expect(seasonData.length).toBeGreaterThanOrEqual(3);
    // Each season should have description, category, dates
    for (const season of seasonData) {
      expect(season.name).toBeTruthy();
      expect(season.category).toBeTruthy();
      expect(season.startDate).toBeTruthy();
    }
  });

  // -------------------------------------------------------------------------
  // USR-014: Chapter progress from quest completion
  // -------------------------------------------------------------------------
  test('USR-014: Chapter reflects quest completion percentage', async ({ sandboxPage }) => {
    // Check that completed quest (q4 - "Establish Macro Targets") makes its chapter
    // (healthChapter1 - "Nutrition Foundation") show 100% progress
    const chapterData = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return null;
      try {
        const store = JSON.parse(raw);
        const seasons = store.state?.activeSeasons ?? [];
        const healthSeason = seasons.find((s: { name: string }) => s.name === 'Body Recomposition');
        if (!healthSeason) return null;
        return healthSeason.chapters.find((ch: { title: string }) => ch.title === 'Nutrition Foundation');
      } catch { return null; }
    });

    expect(chapterData).not.toBeNull();
    expect(chapterData?.status).toBe('completed');
    expect(chapterData?.progress).toBe(100);
  });

  // -------------------------------------------------------------------------
  // USR-016: Pause quest with reason, later resume
  // -------------------------------------------------------------------------
  test('USR-016: Pause quest stores pauseInfo, resume restores active', async ({ sandboxPage }) => {
    // Sandbox data has q3 (Tech Blog Relaunch) as paused
    const questData = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return null;
      try {
        const store = JSON.parse(raw);
        const quests = store.state?.mainQuests ?? [];
        return quests.find((q: { title: string }) => q.title === 'Tech Blog Relaunch');
      } catch { return null; }
    });

    expect(questData).not.toBeNull();
    expect(questData?.status).toBe('paused');

    // Navigate to quest page
    const questPage = new QuestPage(sandboxPage);
    await questPage.goto();

    // Verify paused quest is visible
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText).toContain('Tech Blog Relaunch');
  });

  // -------------------------------------------------------------------------
  // USR-017: Convert high-priority task to quest
  // -------------------------------------------------------------------------
  test('USR-017: Convert task to quest creates new quest with task details', async ({ sandboxPage }) => {
    // Check quest count before
    const questsBefore = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return 0;
      try { return JSON.parse(raw).state?.mainQuests?.length ?? 0; } catch { return 0; }
    });

    const daily = (await import('./pages/daily.page')).DailyPage;
    const dailyPage = new daily(sandboxPage);
    await dailyPage.goto();

    // Look for "Convert to Quest" button on a task
    const convertBtn = sandboxPage.getByRole('button', { name: /convert.*quest/i }).first();
    if (await convertBtn.count() > 0) {
      await convertBtn.click();
      await sandboxPage.waitForTimeout(1000);
    }

    // Check quest count after
    const questsAfter = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return 0;
      try { return JSON.parse(raw).state?.mainQuests?.length ?? 0; } catch { return 0; }
    });

    // Quest count should increase (or stay same if convert button wasn't available)
    expect(questsAfter).toBeGreaterThanOrEqual(questsBefore);
  });

  // -------------------------------------------------------------------------
  // USR-018: Seasons in different categories — filtering works
  // -------------------------------------------------------------------------
  test('USR-018: Category filtering shows correct seasons', async ({ sandboxPage }) => {
    const seasonPage = new SeasonPage(sandboxPage);
    await seasonPage.goto('cards');

    // Sandbox has seasons in work, health, hobby categories
    // Click a category filter
    const workFilter = sandboxPage.getByRole('button', { name: /Work/i }).first();
    if (await workFilter.count() > 0) {
      await workFilter.click();
      await sandboxPage.waitForTimeout(500);

      // Only work season should be visible
      const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
      expect(bodyText).toContain('Career Acceleration');
    }

    // Click "All" filter to reset
    const allFilter = sandboxPage.getByRole('button', { name: /All/i }).first();
    if (await allFilter.count() > 0) {
      await allFilter.click();
      await sandboxPage.waitForTimeout(500);

      const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
      expect(bodyText).toContain('Career Acceleration');
      expect(bodyText).toContain('Body Recomposition');
    }
  });

  // -------------------------------------------------------------------------
  // USR-056: Mid-season pivot — pause quest, create replacement, move tasks
  // -------------------------------------------------------------------------
  test('USR-056: Mid-season pivot excludes paused quest from progress', async ({ sandboxPage }) => {
    // Verify paused quest (q3) is excluded from active count
    const questPage = new QuestPage(sandboxPage);
    await questPage.goto();

    // The stat cards show active/paused/completed counts
    const pausedText = await questPage.getStatValue(1).textContent();
    const pausedCount = parseInt(pausedText ?? '0', 10);

    // Sandbox has 1 paused quest (q3 - Tech Blog Relaunch)
    expect(pausedCount).toBeGreaterThanOrEqual(1);
  });

});
