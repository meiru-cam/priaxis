// tests/e2e/pages/rewards.page.ts
import { type Page, type Locator } from '@playwright/test';

export class RewardsPage {
  readonly page: Page;

  // Header
  readonly pageTitle: Locator;

  // Toolbar
  readonly shuffleButton: Locator;
  readonly redeemSelectedButton: Locator;

  // Board
  readonly stickers: Locator;

  // Verb chips
  readonly verbChips: Locator;

  // Redeemed history
  readonly redeemedSection: Locator;

  // Feedback
  readonly feedbackBanner: Locator;

  constructor(page: Page) {
    this.page = page;

    this.pageTitle = page.locator('h2', { hasText: 'Reward Board' });

    this.shuffleButton = page.getByRole('button', { name: /Shuffle/i });
    this.redeemSelectedButton = page.getByRole('button', { name: /Redeem/i });

    this.stickers = page.locator('[class*="Sticker"], [class*="sticker"]');

    this.verbChips = page.locator('[class*="VerbChip"], [class*="verbChip"]');

    this.redeemedSection = page.locator('text=/Redeemed|History/i');

    this.feedbackBanner = page.locator('[class*="FeedbackBanner"]');
  }

  async goto() {
    await this.page.goto('/rewards');
    await this.page.waitForLoadState('domcontentloaded');
    await this.pageTitle.waitFor({ state: 'visible', timeout: 10_000 });
  }

  async getStickerCount(): Promise<number> {
    return this.stickers.count();
  }

  async selectSticker(index: number) {
    await this.stickers.nth(index).click();
  }

  async redeemSticker(index: number) {
    const sticker = this.stickers.nth(index);
    // Double-click or find redeem button within sticker
    const redeemBtn = sticker.getByRole('button', { name: /redeem/i });
    if (await redeemBtn.count() > 0) {
      await redeemBtn.click();
    } else {
      // Stickers may have a right-click or context menu for redeem
      await sticker.dblclick();
    }
  }

}
