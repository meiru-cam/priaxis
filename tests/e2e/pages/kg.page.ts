// tests/e2e/pages/kg.page.ts
import { type Page, type Locator } from '@playwright/test';

export class KGPage {
  readonly page: Page;

  readonly pageTitle: Locator;
  readonly subtitle: Locator;
  readonly reviewPanel: Locator;
  readonly browserPanel: Locator;
  readonly confirmedCount: Locator;
  readonly proposedCount: Locator;

  constructor(page: Page) {
    this.page = page;

    this.pageTitle = page.locator('h2', { hasText: 'Knowledge Graph' });
    this.subtitle = page.locator('[class*="Subtitle"]');
    this.reviewPanel = page.locator('h3', { hasText: /Pending Review/i });
    this.browserPanel = page.locator('h3', { hasText: /Knowledge Browser/i });
    this.confirmedCount = page.locator('text=/\\d+ confirmed/');
    this.proposedCount = page.locator('text=/\\d+ pending/');
  }

  async goto() {
    await this.page.goto('/kg');
    await this.page.waitForLoadState('domcontentloaded');
    await this.pageTitle.waitFor({ state: 'visible', timeout: 10_000 });
  }
}
