// tests/e2e/pages/reflection.page.ts
//
// Page object for the post-merge Reflection page (T17/T18). The old
// CalendarHeatmap locator was dropped — the new design uses per-period panes
// (Week/Month/Quarter/Year) and there is no calendar heatmap component.

import { type Page, type Locator } from '@playwright/test';

export class ReflectionPage {
  readonly page: Page;

  readonly pageTitle: Locator;
  readonly periodSwitcher: Locator;
  readonly dayTiles: Locator;
  readonly writeReviewButton: Locator;

  constructor(page: Page) {
    this.page = page;

    // ReflectionPage.tsx renders an <h1> with the translated title
    // ("Reflection" in English, "复盘" in Chinese).
    this.pageTitle = page.locator('h1', { hasText: /Reflection|复盘|Summary/i });
    this.periodSwitcher = page.getByRole('group', { name: /period|周期/i });
    this.dayTiles = page.locator('[data-testid^="day-tile-"]');
    this.writeReviewButton = page.getByRole('button', { name: /write .* review/i });
  }

  async goto(period: 'week' | 'month' | 'quarter' | 'year' = 'week') {
    await this.page.goto(`/reflection?period=${period}`);
    await this.page.waitForLoadState('domcontentloaded');
    await this.pageTitle.waitFor({ state: 'visible', timeout: 10_000 });
  }

  async switchPeriod(period: 'week' | 'month' | 'quarter' | 'year') {
    await this.periodSwitcher
      .getByRole('button', { name: new RegExp(`^${period}`, 'i') })
      .click();
  }
}
