// src/lib/mcp.ts
//
// Obsidian vault client — thin HTTP wrapper around the bridge's
// /obsidian/* REST endpoints. Preserves the `mcpClient.callTool()` shape
// that pre-dated the MCP-subprocess removal so existing callers
// (tools.ts, obsidian-sync-service.ts) keep working.

import { BRIDGE_URL, bridgeHeaders } from './bridge';

async function bridgeFetch<T = unknown>(
    path: string,
    init?: RequestInit,
): Promise<T> {
    const res = await fetch(`${BRIDGE_URL}${path}`, {
        ...init,
        headers: { ...bridgeHeaders(), ...(init?.headers || {}) },
    });
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Bridge ${res.status}: ${body || res.statusText}`);
    }
    return res.json() as Promise<T>;
}

function normalizeToolName(name: string): string {
    // Historical callers use both `search_vault` and `search-vault`
    return name.replace(/_/g, '-');
}

function pickPath(args: Record<string, unknown>): string {
    const candidate = args.path ?? args.name ?? args.file ?? args.filename;
    if (typeof candidate !== 'string' || !candidate.trim()) {
        throw new Error('path is required');
    }
    return candidate;
}

class MCPClient {
    /**
     * Preserved for backward compatibility. The vault is now accessed via
     * stateless HTTP calls, so there is no persistent connection to manage.
     */
    isAvailable(): boolean {
        return true;
    }

    async ensureConnected(): Promise<boolean> {
        return true;
    }

    async connect(): Promise<void> {
        /* No-op — HTTP fetches are stateless */
    }

    async callTool(
        toolName: string,
        args: Record<string, unknown> = {},
    ): Promise<unknown> {
        const name = normalizeToolName(toolName);

        switch (name) {
            case 'search-vault': {
                const query = args.query;
                if (typeof query !== 'string' || !query.trim()) {
                    throw new Error('search-vault: query is required');
                }
                return bridgeFetch('/obsidian/search', {
                    method: 'POST',
                    body: JSON.stringify({ query, limit: args.limit }),
                });
            }

            case 'read-note': {
                const path = pickPath(args);
                const url = `/obsidian/note?path=${encodeURIComponent(path)}`;
                return bridgeFetch(url);
            }

            case 'create-note': {
                const path = pickPath(args);
                const content = args.content;
                if (typeof content !== 'string') {
                    throw new Error('create-note: content is required');
                }
                return bridgeFetch('/obsidian/note', {
                    method: 'POST',
                    body: JSON.stringify({ path, content }),
                });
            }

            case 'edit-note': {
                const path = pickPath(args);
                const content = args.content;
                if (typeof content !== 'string') {
                    throw new Error('edit-note: content is required');
                }
                return bridgeFetch('/obsidian/note', {
                    method: 'PUT',
                    body: JSON.stringify({ path, content }),
                });
            }

            case 'list-vault': {
                const path = typeof args.path === 'string' ? args.path : '';
                return bridgeFetch('/obsidian/list', {
                    method: 'POST',
                    body: JSON.stringify({ path }),
                });
            }

            case 'move-note': {
                const from = args.from;
                const to = args.to;
                if (typeof from !== 'string' || !from.trim()) {
                    throw new Error('move-note: from is required');
                }
                if (typeof to !== 'string' || !to.trim()) {
                    throw new Error('move-note: to is required');
                }
                return bridgeFetch('/obsidian/move', {
                    method: 'POST',
                    body: JSON.stringify({ from, to }),
                });
            }

            case 'get-frontmatter': {
                const path = pickPath(args);
                const url = `/obsidian/frontmatter?path=${encodeURIComponent(path)}`;
                return bridgeFetch(url);
            }

            case 'set-frontmatter': {
                const path = pickPath(args);
                const key = args.key;
                const value = args.value;
                if (typeof key !== 'string' || !key.trim()) {
                    throw new Error('set-frontmatter: key is required');
                }
                if (typeof value !== 'string') {
                    throw new Error('set-frontmatter: value must be a string');
                }
                return bridgeFetch('/obsidian/frontmatter', {
                    method: 'POST',
                    body: JSON.stringify({ path, action: 'set', key, value }),
                });
            }

            case 'delete-frontmatter-key': {
                const path = pickPath(args);
                const key = args.key;
                if (typeof key !== 'string' || !key.trim()) {
                    throw new Error('delete-frontmatter-key: key is required');
                }
                return bridgeFetch('/obsidian/frontmatter', {
                    method: 'POST',
                    body: JSON.stringify({ path, action: 'delete', key }),
                });
            }

            case 'append-log': {
                const entry = args.entry;
                if (typeof entry !== 'string' || !entry.trim()) {
                    throw new Error('append-log: entry is required');
                }
                return bridgeFetch('/obsidian/log/append', {
                    method: 'POST',
                    body: JSON.stringify({ entry, category: args.category }),
                });
            }

            default:
                throw new Error(
                    `Tool "${toolName}" is not supported by the direct vault bridge. ` +
                    `Supported: search-vault, read-note, create-note, edit-note, ` +
                    `list-vault, move-note, get-frontmatter, set-frontmatter, ` +
                    `delete-frontmatter-key, append-log.`,
                );
        }
    }
}

export const mcpClient = new MCPClient();
