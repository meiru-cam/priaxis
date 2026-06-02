// tests/e2e/reflection-merge.spec.ts
//
// End-to-end coverage for the Weekly → Reflection merge (T18).
//
// What we verify from a user perspective:
//   1. `/weekly` redirects to `/reflection?period=week`
//   2. The period switcher exposes exactly Week/Month/Quarter/Year (no Day)
//   3. Week pane renders 7 day tiles and clicking one opens DailySuccessModal
//   4. Writing a weekly review (4 sections + save) surfaces the review in the
//      saved-items list under the page
//   5. Switching periods updates the `?period=` URL param
//   6. The left sidebar no longer carries a "weekly" tab
//
// Run: npx playwright test tests/e2e/reflection-merge.spec.ts

import { test, expect } from './fixtures';

test.describe('Weekly → Reflection merge', () => {
  test('/weekly redirects to /reflection?period=week', async ({ sandboxPage }) => {
    await sandboxPage.goto('/weekly');
    await expect(sandboxPage).toHaveURL(/\/reflection\?period=week/);
  });

  test('Reflection page shows 4-button period switcher (no Day pane)', async ({
    sandboxPage,
  }) => {
    await sandboxPage.goto('/reflection?period=week');

    // The PeriodSwitcher renders a `role="group"` with one button per period.
    const switcher = sandboxPage.getByRole('group', { name: /period|周期/i });
    await expect(switcher.getByRole('button', { name: /^week/i })).toBeVisible();
    await expect(switcher.getByRole('button', { name: /^month/i })).toBeVisible();
    await expect(switcher.getByRole('button', { name: /^quarter/i })).toBeVisible();
    await expect(switcher.getByRole('button', { name: /^year/i })).toBeVisible();

    // There should be no "Day" button inside the switcher.
    await expect(switcher.getByRole('button', { name: /^day$/i })).toHaveCount(0);
  });

  test('Week pane shows 7 day tiles; clicking opens DailySuccessModal', async ({
    sandboxPage,
  }) => {
    await sandboxPage.goto('/reflection?period=week');

    const tiles = sandboxPage.locator('[data-testid^="day-tile-"]');
    await expect(tiles).toHaveCount(7);

    await tiles.first().click();

    // DailySuccessModal exposes the JournalCardGrid columns; the
    // mood-selector group is a stable, unique signal that the modal opened.
    await expect(sandboxPage.locator('[data-testid="mood-selector"]')).toBeVisible();
  });

  test('Write weekly review → fill 4 sections → save → appears in saved list', async ({
    sandboxPage,
  }) => {
    await sandboxPage.goto('/reflection?period=week');

    await sandboxPage.getByRole('button', { name: /write weekly review/i }).click();

    // ReviewModal wires labels via `htmlFor` to the underlying textareas.
    await sandboxPage.getByLabel(/^successes$/i).fill('Shipped reflection redesign');
    await sandboxPage.getByLabel(/^gratitude$/i).fill('M for coffee');
    await sandboxPage.getByLabel(/^adventures$/i).fill('Tried solo pomodoros');
    await sandboxPage.getByLabel(/^excitements$/i).fill('Invite to design crit');

    await sandboxPage.getByRole('button', { name: /save review/i }).click();

    // The saved review surfaces via SavedItemsSection.
    await expect(
      sandboxPage.getByText('Shipped reflection redesign').first(),
    ).toBeVisible();
  });

  test('Period switcher syncs to URL', async ({ sandboxPage }) => {
    await sandboxPage.goto('/reflection?period=week');

    await sandboxPage
      .getByRole('group', { name: /period|周期/i })
      .getByRole('button', { name: /^month/i })
      .click();

    await expect(sandboxPage).toHaveURL(/period=month/);
  });

  test('Sidebar no longer shows Weekly tab', async ({ sandboxPage }) => {
    await sandboxPage.goto('/daily');
    // Sidebar tabs are tagged with `data-tab-id` in `Navigation.tsx`.
    await expect(sandboxPage.locator('[data-tab-id="weekly"]')).toHaveCount(0);
  });
});
