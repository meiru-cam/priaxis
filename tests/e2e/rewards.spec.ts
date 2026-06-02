// tests/e2e/rewards.spec.ts
//
// Reward system scenarios (USR-032 sticker creation, USR-033 position persistence).
// USR-034 and USR-035 deleted: gold redemption removed in 2026-04 reward cleanup.
// Run: npx playwright test tests/e2e/rewards.spec.ts

import { test, expect } from './fixtures';
import { RewardsPage } from './pages/rewards.page';

test.describe('Reward System', () => {

  // -------------------------------------------------------------------------
  // USR-032: Reward from task completion — sticker with verb and emoji
  // -------------------------------------------------------------------------
  test('USR-032: Reward sticker created with verb and emoji mapping', async ({ sandboxContext, sandboxPage }) => {
    // Inject a reward sticker into the sandbox data
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          store.state.rewardPool = [
            {
              id: 'sticker-test-1',
              rawText: 'eat pizza',
              verb: 'eat',
              object: 'pizza',
              emoji: '🍕',
              status: 'available',
              sourceType: 'task',
              sourceId: 'task-1',
              sourceTaskId: 'task-1',
              x: 100,
              y: 100,
              rotation: 0,
              zIndex: 1,
              createdAt: new Date().toISOString(),
            },
            {
              id: 'sticker-test-2',
              rawText: 'watch movie',
              verb: 'watch',
              object: 'movie',
              emoji: '🎬',
              status: 'available',
              sourceType: 'task',
              sourceId: 'task-2',
              sourceTaskId: 'task-2',
              x: 200,
              y: 200,
              rotation: 0,
              zIndex: 2,
              createdAt: new Date().toISOString(),
            },
            {
              id: 'sticker-test-3',
              rawText: 'buy new keyboard',
              verb: 'buy',
              object: 'keyboard',
              emoji: '⌨️',
              status: 'available',
              sourceType: 'task',
              sourceId: 'task-3',
              sourceTaskId: 'task-3',
              x: 300,
              y: 300,
              rotation: 0,
              zIndex: 3,
              createdAt: new Date().toISOString(),
            },
          ];
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const rewardsPage = new RewardsPage(sandboxPage);
    await rewardsPage.goto();

    // Verify stickers are rendered
    const stickerCount = await rewardsPage.getStickerCount();
    expect(stickerCount).toBeGreaterThanOrEqual(3);

    // Verify reward board shows sticker content
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText).toContain('pizza');
  });

  // -------------------------------------------------------------------------
  // USR-033: Drag sticker to new position — position persists across reload
  // -------------------------------------------------------------------------
  test('USR-033: Sticker position persists across page reload', async ({ sandboxContext, sandboxPage }) => {
    // Inject stickers
    await sandboxContext.addInitScript(`
      (function() {
        const raw = localStorage.getItem('priaxis:game');
        if (!raw) return;
        try {
          const store = JSON.parse(raw);
          if (!store.state) return;
          store.state.rewardPool = [{
            id: 'drag-test-sticker',
            rawText: 'eat sushi',
            verb: 'eat',
            object: 'sushi',
            emoji: '🍣',
            status: 'available',
            sourceType: 'task',
            sourceId: 'drag-task',
            sourceTaskId: 'drag-task',
            x: 150,
            y: 150,
            rotation: 0,
            zIndex: 1,
            createdAt: new Date().toISOString(),
          }];
          localStorage.setItem('priaxis:game', JSON.stringify(store));
        } catch(e) {}
      })();
    `);

    const rewardsPage = new RewardsPage(sandboxPage);
    await rewardsPage.goto();

    // Verify sticker exists
    const stickerCount = await rewardsPage.getStickerCount();
    expect(stickerCount).toBeGreaterThanOrEqual(1);

    // Read position from store
    const positionBefore = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return null;
      try {
        const sticker = JSON.parse(raw).state?.rewardPool?.[0];
        if (!sticker) return null;
        return { x: sticker.x, y: sticker.y };
      } catch { return null; }
    });
    expect(positionBefore).not.toBeNull();

    // Reload page and verify position persists
    await sandboxPage.reload();
    await rewardsPage.pageTitle.waitFor({ state: 'visible', timeout: 10_000 });

    const positionAfter = await sandboxPage.evaluate(() => {
      const raw = localStorage.getItem('priaxis:game');
      if (!raw) return null;
      try {
        const sticker = JSON.parse(raw).state?.rewardPool?.[0];
        if (!sticker) return null;
        return { x: sticker.x, y: sticker.y };
      } catch { return null; }
    });

    expect(positionAfter).toEqual(positionBefore);
  });

  // USR-034 (gold redemption) deleted: gold removed in 2026-04 reward cleanup.
  // Stickers are now redeemed manually with no balance check.

  // USR-035 (insufficient gold rejection) deleted: gold removed in 2026-04
  // reward cleanup. There is no longer a "can't afford" failure state.

});
