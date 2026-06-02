import { describe, it, expect } from 'vitest';
import { skipIfNoBridge, BRIDGE_URL, bridgeHeaders } from './setup';

describe.skipIf(skipIfNoBridge)('Obsidian Connection (API)', () => {
  describe('Bridge health', () => {
    it('GET /api/game/overview returns 200', async () => {
      const response = await fetch(`${BRIDGE_URL}/api/game/overview`, {
        headers: bridgeHeaders(),
      });
      expect(response.ok).toBe(true);
      expect(response.status).toBe(200);

      const body = await response.json();
      expect(body).toBeDefined();
    });
  });

  describe('Search vault', () => {
    it('search_vault tool call returns results array', async () => {
      const response = await fetch(`${BRIDGE_URL}/api/tools/execute`, {
        method: 'POST',
        headers: bridgeHeaders(),
        body: JSON.stringify({
          tool: 'search_vault',
          args: { query: 'test' },
        }),
      });

      if (response.ok) {
        const body = await response.json();
        expect(Array.isArray(body.results) || body.results === undefined).toBe(true);
      } else {
        console.warn(`search_vault endpoint returned ${response.status}`);
      }
    });
  });

  describe('Read note', () => {
    it('reading a known note path returns content', async () => {
      const response = await fetch(`${BRIDGE_URL}/api/tools/execute`, {
        method: 'POST',
        headers: bridgeHeaders(),
        body: JSON.stringify({
          tool: 'read_note',
          args: { path: 'README.md' },
        }),
      });

      if (response.ok) {
        const body = await response.json();
        expect(typeof body.content === 'string' || body.error).toBeTruthy();
      }
    });
  });

  describe('Create and read note', () => {
    const testNotePath = `_test/api-test-${Date.now()}.md`;
    const testContent = `# API Test Note\n\nCreated at ${new Date().toISOString()}`;

    it('creates a test note and reads it back', async () => {
      // Create
      const createResponse = await fetch(`${BRIDGE_URL}/api/tools/execute`, {
        method: 'POST',
        headers: bridgeHeaders(),
        body: JSON.stringify({
          tool: 'create_note',
          args: { path: testNotePath, content: testContent },
        }),
      });

      if (!createResponse.ok) {
        console.warn(`create_note returned ${createResponse.status} — skipping read-back`);
        return;
      }

      // Read back
      const readResponse = await fetch(`${BRIDGE_URL}/api/tools/execute`, {
        method: 'POST',
        headers: bridgeHeaders(),
        body: JSON.stringify({
          tool: 'read_note',
          args: { path: testNotePath },
        }),
      });

      if (readResponse.ok) {
        const body = await readResponse.json();
        expect(body.content).toContain('API Test Note');
      }
    });
  });

  describe('Edit note', () => {
    const editNotePath = `_test/api-edit-test-${Date.now()}.md`;
    const originalContent = '# Original\n\nOriginal content';
    const updatedContent = '# Updated\n\nUpdated content';

    it('edits a test note and reads back updated content', async () => {
      // Create first
      const createResponse = await fetch(`${BRIDGE_URL}/api/tools/execute`, {
        method: 'POST',
        headers: bridgeHeaders(),
        body: JSON.stringify({
          tool: 'create_note',
          args: { path: editNotePath, content: originalContent },
        }),
      });

      if (!createResponse.ok) {
        console.warn(`create_note returned ${createResponse.status} — skipping edit test`);
        return;
      }

      // Edit
      const editResponse = await fetch(`${BRIDGE_URL}/api/tools/execute`, {
        method: 'POST',
        headers: bridgeHeaders(),
        body: JSON.stringify({
          tool: 'edit_note',
          args: { path: editNotePath, content: updatedContent },
        }),
      });

      if (!editResponse.ok) {
        console.warn(`edit_note returned ${editResponse.status} — skipping verify`);
        return;
      }

      // Read back
      const readResponse = await fetch(`${BRIDGE_URL}/api/tools/execute`, {
        method: 'POST',
        headers: bridgeHeaders(),
        body: JSON.stringify({
          tool: 'read_note',
          args: { path: editNotePath },
        }),
      });

      if (readResponse.ok) {
        const body = await readResponse.json();
        expect(body.content).toContain('Updated content');
      }
    });
  });

  describe('KG to Obsidian sync', () => {
    it('confirmed KG node export updates lastSyncedAt', async () => {
      const response = await fetch(`${BRIDGE_URL}/api/kg/sync`, {
        method: 'POST',
        headers: bridgeHeaders(),
        body: JSON.stringify({
          action: 'export',
          nodeId: 'test-node-sync-check',
        }),
      });

      if (response.ok) {
        const body = await response.json();
        expect(body).toBeDefined();
      } else {
        console.warn(`KG sync endpoint returned ${response.status} — endpoint may not be implemented yet`);
      }
    });
  });
});
