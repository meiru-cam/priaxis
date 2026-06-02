// tests/e2e/pages/quest.page.ts
import { type Page, type Locator } from '@playwright/test';

export class QuestPage {
  readonly page: Page;

  readonly pageTitle: Locator;
  readonly createQuestButton: Locator;
  readonly statCards: Locator;
  readonly filterBar: Locator;
  readonly questList: Locator;

  constructor(page: Page) {
    this.page = page;

    this.pageTitle = page.locator('h2', { hasText: 'Quests' });
    this.createQuestButton = page.getByRole('button', { name: /Create Quest/i });
    this.statCards = page.locator('[class*="StatCard"]');
    this.filterBar = page.locator('[class*="FilterBar"]');
    this.questList = page.locator('[class*="QuestList"], [class*="questList"]');
  }

  async goto() {
    await this.page.goto('/quest');
    await this.page.waitForLoadState('domcontentloaded');
    await this.pageTitle.waitFor({ state: 'visible', timeout: 10_000 });
  }

  async openCreateForm() {
    await this.createQuestButton.click();
    await this.page.locator('[class*="Modal"], [role="dialog"]').waitFor({ state: 'visible' });
  }

  /** Filter quests by importance */
  async filterByImportance(level: 'all' | 'important') {
    await this.page.getByRole('button', { name: new RegExp(level, 'i') }).click();
  }

  /** Get quest card by title */
  getQuestCard(title: string): Locator {
    return this.page.locator('[class*="Quest"]', { hasText: title });
  }

  /** Get stat value by index (0: active, 1: paused, 2: completed, 3: avg progress) */
  getStatValue(index: number): Locator {
    return this.statCards.nth(index).locator('[class*="StatValue"]');
  }
}
