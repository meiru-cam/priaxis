// tests/e2e/pages/daily.page.ts
import { type Page, type Locator } from '@playwright/test';

export class DailyPage {
  readonly page: Page;

  // Header
  readonly pageTitle: Locator;
  readonly addTaskButton: Locator;
  readonly matrixViewButton: Locator;
  readonly listViewButton: Locator;

  // Quick-add form
  readonly quickAddInput: Locator;
  readonly quickAddSubmit: Locator;

  // Task list
  readonly taskItems: Locator;
  readonly completedSection: Locator;

  // Habits section
  readonly habitSection: Locator;

  // Recurring section
  readonly recurringSection: Locator;

  constructor(page: Page) {
    this.page = page;

    this.pageTitle = page.locator('h2', { hasText: 'Daily Tasks' });
    this.addTaskButton = page.getByRole('button', { name: /Add Task/i });
    this.matrixViewButton = page.getByRole('button', { name: /Matrix/i });
    this.listViewButton = page.getByRole('button', { name: /List/i });

    this.quickAddInput = page.getByPlaceholder(/Quick add task/i);
    this.quickAddSubmit = page.getByRole('button', { name: /^Add$/i });

    // TaskItem components render as styled divs with task names
    this.taskItems = page.locator('[class*="TaskItem"], [class*="taskItem"]');
    this.completedSection = page.locator('h4', { hasText: /Completed/i });

    this.habitSection = page.locator('text=Habits');
    this.recurringSection = page.locator('text=Recurring');
  }

  async goto() {
    await this.page.goto('/daily');
    await this.page.waitForLoadState('domcontentloaded');
    // Wait for page content to render
    await this.pageTitle.waitFor({ state: 'visible', timeout: 10_000 });
  }

  async quickAddTask(name: string) {
    await this.quickAddInput.fill(name);
    await this.quickAddSubmit.click();
  }

  async switchToListView() {
    await this.listViewButton.click();
  }

  async switchToMatrixView() {
    await this.matrixViewButton.click();
  }

  /** Click the complete button on the first task matching the given name */
  async completeTask(taskName: string) {
    const taskRow = this.page.locator(`text=${taskName}`).first();
    // The complete button is within the same task item container
    const taskContainer = taskRow.locator('..').locator('..');
    const completeBtn = taskContainer.getByRole('button', { name: /Mark as complete/i });
    await completeBtn.click();
  }

  /** Get count of visible task items */
  async getTaskCount(): Promise<number> {
    // Count task names visible on the page (pending tasks)
    return this.taskItems.count();
  }

  /** Check if a task with the given name is visible */
  async hasTask(name: string): Promise<boolean> {
    return this.page.locator(`text=${name}`).first().isVisible();
  }

  /** Get overdue task indicators */
  get overdueIndicators(): Locator {
    return this.page.locator('[class*="overdue" i], [class*="Overdue" i], text=/overdue/i');
  }

  /** Open task form modal */
  async openTaskForm() {
    await this.addTaskButton.click();
  }

  /** Archive a completed task via its context menu or archive button */
  async archiveTask(taskName: string) {
    const taskRow = this.page.locator(`text=${taskName}`).first();
    const taskContainer = taskRow.locator('..').locator('..');
    const archiveBtn = taskContainer.getByRole('button', { name: /archive/i });
    await archiveBtn.click();
  }
}
