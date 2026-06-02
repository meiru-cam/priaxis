// tests/e2e/pages/season.page.ts
import { type Page, type Locator } from '@playwright/test';

export class SeasonPage {
  readonly page: Page;

  // Header
  readonly pageTitle: Locator;
  readonly createSeasonButton: Locator;

  // View toggles
  readonly graphViewButton: Locator;
  readonly cardsViewButton: Locator;

  // Stats
  readonly statCards: Locator;

  // Season cards (cards view)
  readonly seasonCards: Locator;

  // Filter bar
  readonly filterBar: Locator;

  constructor(page: Page) {
    this.page = page;

    this.pageTitle = page.locator('h2', { hasText: 'Epic' });
    this.createSeasonButton = page.getByRole('button', { name: /Create Epic/i });

    this.graphViewButton = page.getByRole('button', { name: /Graph/i });
    this.cardsViewButton = page.getByRole('button', { name: /Cards/i });

    this.statCards = page.locator('[class*="StatCard"]');
    this.seasonCards = page.locator('[class*="SeasonCard"]');

    this.filterBar = page.locator('[class*="FilterBar"]');
  }

  async goto(view: 'graph' | 'cards' = 'graph') {
    await this.page.goto(`/season?view=${view}`);
    await this.page.waitForLoadState('domcontentloaded');
    await this.pageTitle.waitFor({ state: 'visible', timeout: 10_000 });
  }

  async openCreateWizard() {
    await this.createSeasonButton.click();
    // Wait for wizard modal to appear
    await this.page.locator('[class*="Modal"], [role="dialog"]').waitFor({ state: 'visible' });
  }

  async fillWizardStep1(data: {
    name: string;
    category?: string;
    description?: string;
    startDate?: string;
    endDate?: string;
  }) {
    // Name field
    const nameInput = this.page.locator('input[placeholder*="name" i], input[placeholder*="Name" i]').first();
    await nameInput.fill(data.name);

    // Category select
    if (data.category) {
      const categorySelect = this.page.locator('select').first();
      await categorySelect.selectOption({ label: data.category });
    }
  }

  async nextWizardStep() {
    const nextBtn = this.page.getByRole('button', { name: /Next|Continue/i });
    await nextBtn.click();
  }

  async submitWizard() {
    const submitBtn = this.page.getByRole('button', { name: /Create|Save|Submit/i }).last();
    await submitBtn.click();
  }

  /** Get season card by name */
  getSeasonCard(name: string): Locator {
    return this.page.locator('[class*="SeasonCard"]', { hasText: name });
  }

  /** Get chapter elements within a season */
  getChapters(seasonName: string): Locator {
    return this.getSeasonCard(seasonName).locator('[class*="chapter" i], [class*="Chapter"]');
  }

  /** Filter seasons by category */
  async filterByCategory(category: string) {
    await this.page.getByRole('button', { name: new RegExp(category, 'i') }).click();
  }

  /** Count visible seasons */
  async getSeasonCount(): Promise<number> {
    return this.seasonCards.count();
  }

  /** Switch to cards view */
  async switchToCardsView() {
    await this.cardsViewButton.click();
  }

  /** Switch to graph view */
  async switchToGraphView() {
    await this.graphViewButton.click();
  }
}
