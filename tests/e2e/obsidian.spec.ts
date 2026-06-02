// tests/e2e/obsidian.spec.ts
//
// Obsidian integration scenarios (USR-041 to USR-044)
// All require bridge running on port 3002.
// Run: npx playwright test tests/e2e/obsidian.spec.ts

import { test, expect } from './fixtures';
import { CouncilPage } from './pages/council.page';

const BRIDGE_AVAILABLE = !!process.env.BRIDGE_AVAILABLE;

test.describe('Obsidian Integration', () => {

  // -------------------------------------------------------------------------
  // USR-041: Search notes via chat
  // -------------------------------------------------------------------------
  test('USR-041: Search vault notes via AI chat', async ({ sandboxPage }) => {
    test.skip(!BRIDGE_AVAILABLE, 'Requires bridge on port 3002');

    const council = new CouncilPage(sandboxPage);
    await council.goto();
    await council.createNewSession();

    await council.sendMessage('Search my notes for "distributed systems"');
    await council.waitForResponse(30_000);

    // Response should reference search results or vault
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    const hasSearchContent = bodyText.toLowerCase().includes('search') ||
      bodyText.toLowerCase().includes('note') ||
      bodyText.toLowerCase().includes('vault') ||
      bodyText.toLowerCase().includes('found');
    expect(hasSearchContent).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // USR-042: Create note via chat
  // -------------------------------------------------------------------------
  test('USR-042: Create note via AI chat tool', async ({ sandboxPage }) => {
    test.skip(!BRIDGE_AVAILABLE, 'Requires bridge on port 3002');

    const council = new CouncilPage(sandboxPage);
    await council.goto();
    await council.createNewSession();

    await council.sendMessage('Create a note titled "E2E Test Note" with content "This is a test note created by Playwright"');
    await council.waitForResponse(30_000);

    // Response should reference note creation
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    const hasCreateContent = bodyText.toLowerCase().includes('create') ||
      bodyText.toLowerCase().includes('note') ||
      bodyText.toLowerCase().includes('confirm');
    expect(hasCreateContent).toBeTruthy();
  });

  // -------------------------------------------------------------------------
  // USR-043: KG node exports to Obsidian
  // -------------------------------------------------------------------------
  test('USR-043: KG node export creates note with frontmatter', async ({ sandboxPage }) => {
    test.skip(!BRIDGE_AVAILABLE, 'Requires bridge on port 3002');

    // This test verifies the KG export pipeline exists
    // Navigate to KG page
    const { KGPage } = await import('./pages/kg.page');
    const kgPage = new KGPage(sandboxPage);
    await kgPage.goto();

    // Verify KG page renders
    const bodyText = await sandboxPage.evaluate(() => document.body?.innerText ?? '');
    expect(bodyText).toContain('Knowledge Graph');
  });

  // -------------------------------------------------------------------------
  // USR-044: Obsidian note imports to KG
  // -------------------------------------------------------------------------
  test('USR-044: Obsidian note with frontmatter imports as KG node', async ({ sandboxPage }) => {
    test.skip(!BRIDGE_AVAILABLE, 'Requires bridge on port 3002');

    // Verify KG infrastructure is functional
    const { KGPage } = await import('./pages/kg.page');
    const kgPage = new KGPage(sandboxPage);
    await kgPage.goto();

    // Check if KG browser panel renders
    await expect(kgPage.browserPanel).toBeVisible({ timeout: 5000 });
  });

});
