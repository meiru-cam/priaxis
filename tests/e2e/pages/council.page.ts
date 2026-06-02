// tests/e2e/pages/council.page.ts
import { type Page, type Locator } from '@playwright/test';

export class CouncilPage {
  readonly page: Page;

  // Sidebar
  readonly newConversationButton: Locator;
  readonly sessionList: Locator;
  readonly mentorChips: Locator;

  // Chat area
  readonly chatInput: Locator;
  readonly sendButton: Locator;
  readonly chatMessages: Locator;
  readonly thinkingIndicator: Locator;
  readonly emptyState: Locator;

  // Session header
  readonly sessionTitle: Locator;

  constructor(page: Page) {
    this.page = page;

    // Sidebar elements
    this.newConversationButton = page.getByRole('button', { name: /New Conversation/i });
    this.sessionList = page.locator('[class*="SessionList"], [class*="sessionList"]');
    this.mentorChips = page.locator('[class*="MentorChip"], button[title*="Start session with"]');

    // Chat area
    this.chatInput = page.locator('textarea[placeholder*="Message"]');
    this.sendButton = page.getByRole('button', { name: 'Send message' });
    this.chatMessages = page.locator('[class*="UserBubble"], [class*="AssistantBubble"]');
    this.thinkingIndicator = page.locator('text=Thinking');
    this.emptyState = page.locator('text=Start a conversation or select a session');

    // Header
    this.sessionTitle = page.locator('h2').first();
  }

  async goto() {
    await this.page.goto('/ai');
    await this.page.waitForLoadState('domcontentloaded');
    // Wait for either the empty state or a session to be visible
    await this.page.waitForTimeout(1000);
  }

  async clickMentor(mentorName: string) {
    const chip = this.page.locator(`button[title*="${mentorName}"]`).first();
    if (await chip.count() > 0) {
      await chip.click();
      return;
    }
    // Fallback: click mentor chip by partial text match
    await this.mentorChips.filter({ hasText: new RegExp(mentorName, 'i') }).first().click();
  }

  async createNewSession() {
    await this.newConversationButton.click();
    // Wait for input to become enabled
    await this.chatInput.waitFor({ state: 'visible', timeout: 5000 });
  }

  async sendMessage(text: string) {
    await this.chatInput.fill(text);
    await this.sendButton.click();
  }

  async waitForResponse(timeoutMs = 30_000) {
    // Wait for thinking indicator to appear then disappear, or for a new assistant message
    try {
      await this.thinkingIndicator.waitFor({ state: 'visible', timeout: 5000 });
      await this.thinkingIndicator.waitFor({ state: 'hidden', timeout: timeoutMs });
    } catch {
      // Thinking indicator may have appeared and disappeared already
    }
    // Wait a beat for the DOM to settle
    await this.page.waitForTimeout(500);
  }

  async getMessageCount(): Promise<number> {
    return this.chatMessages.count();
  }

  async selectSession(index: number) {
    const sessions = this.page.locator('[class*="SessionItem"]');
    await sessions.nth(index).click();
  }

  async getSessionCount(): Promise<number> {
    return this.page.locator('[class*="SessionItem"]').count();
  }

  /** Get all session items in the sidebar */
  get sessionItems(): Locator {
    return this.page.locator('[class*="SessionItem"]');
  }

  /** Delete a session by clicking the delete button */
  async deleteSession(index: number) {
    const session = this.page.locator('[class*="SessionItem"]').nth(index);
    // Hover to reveal delete button
    await session.hover();
    const deleteBtn = session.locator('button[title="Delete conversation"]');
    await deleteBtn.click();
  }

  /** Get confirmation cards in the chat */
  get confirmationCards(): Locator {
    return this.page.locator('[class*="ConfirmationCard"], [class*="confirmationCard"]');
  }

  /** Get user message bubbles */
  get userMessages(): Locator {
    return this.page.locator('[class*="UserBubble"]');
  }

  /** Get assistant message bubbles */
  get assistantMessages(): Locator {
    return this.page.locator('[class*="AssistantBubble"]');
  }

  /** System messages (slash command feedback) */
  get systemMessages(): Locator {
    return this.page.locator('[class*="SystemMessage"]');
  }
}
