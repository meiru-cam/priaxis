import { mcpClient } from '../lib/mcp';
import { useKGStore } from '../stores/kg-store';
import type { KGNode, KGNodeType } from '../lib/kg/types';

export interface IngestResult {
  notesScanned: number;
  nodesCreated: number;
  nodesSkipped: number;
  errors: string[];
}

export interface ExportResult {
  notesCreated: number;
  errors: string[];
}

interface FrontmatterData {
  type?: string;
  tags?: string[];
  confidence?: number;
  kg_node_id?: string;
}

const VALID_TYPES = new Set<string>(['value', 'belief', 'pattern', 'skill', 'goal']);

const INGEST_FOLDERS = [
  'Priaxis/Values',
  'Priaxis/Patterns',
  'Priaxis/Beliefs',
  'Priaxis/Skills',
  'Priaxis/Goals',
];

function parseFrontmatter(content: string): { frontmatter: FrontmatterData; body: string } {
  const fmMatch = content.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!fmMatch) return { frontmatter: {}, body: content };

  const fmRaw = fmMatch[1];
  const body = fmMatch[2].trim();
  const fm: FrontmatterData = {};

  for (const line of fmRaw.split('\n')) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'type') fm.type = val;
    if (key === 'confidence') {
      const parsed = parseFloat(val);
      if (!isNaN(parsed)) fm.confidence = parsed;
    }
    if (key === 'kg_node_id') fm.kg_node_id = val;
    if (key === 'tags') {
      const arrayMatch = val.match(/^\[(.*)\]$/);
      if (arrayMatch) {
        fm.tags = arrayMatch[1].split(',').map((t) => t.trim());
      }
    }
  }

  return { frontmatter: fm, body };
}

function extractWikilinks(text: string): string[] {
  const matches = text.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g);
  return [...matches].map((m) => m[1]);
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30);
}

export async function ingestFromVault(): Promise<IngestResult> {
  const result: IngestResult = { notesScanned: 0, nodesCreated: 0, nodesSkipped: 0, errors: [] };
  const existingNodes = useKGStore.getState().nodes;
  const syncedPaths = new Set(
    existingNodes.filter((n) => n.sourceNoteId).map((n) => n.sourceNoteId),
  );
  const newNodes: KGNode[] = [];

  for (const folder of INGEST_FOLDERS) {
    try {
      const searchResult = await mcpClient.callTool('search_vault', {
        query: folder,
        limit: 50,
      });

      // Handle both array and MCP content-block response shapes
      let notes: unknown[];
      if (Array.isArray(searchResult)) {
        notes = searchResult;
      } else if (searchResult && typeof searchResult === 'object' && 'content' in (searchResult as Record<string, unknown>)) {
        const content = (searchResult as { content: unknown[] }).content;
        notes = Array.isArray(content) ? content : [];
      } else {
        notes = [];
      }

      for (const note of notes) {
        const notePath = typeof note === 'string' ? note : (note as { path?: string }).path;
        if (!notePath || !notePath.startsWith(folder)) continue;

        result.notesScanned++;

        if (syncedPaths.has(notePath)) {
          result.nodesSkipped++;
          continue;
        }

        try {
          const readResult = await mcpClient.callTool('read_note', { path: notePath });
          const content = typeof readResult === 'string'
            ? readResult
            : (readResult as { content?: string }).content ?? '';

          if (!content) continue;

          const { frontmatter, body } = parseFrontmatter(content);

          let nodeType: KGNodeType | null = null;
          if (frontmatter.type && VALID_TYPES.has(frontmatter.type)) {
            nodeType = frontmatter.type as KGNodeType;
          } else {
            const folderType = folder.split('/').pop()?.toLowerCase().replace(/s$/, '');
            if (folderType && VALID_TYPES.has(folderType)) {
              nodeType = folderType as KGNodeType;
            }
          }

          if (!nodeType) continue;

          const label = notePath.split('/').pop()?.replace('.md', '') ?? 'Untitled';
          if (!label.trim()) continue;
          const wikilinks = extractWikilinks(body);
          const now = new Date().toISOString();

          // Resolve wikilinks to existing KG node IDs where possible
          const resolvedLinks = wikilinks
            .map((wl) => existingNodes.find((n) => n.label === wl)?.id)
            .filter((id): id is string => !!id);

          const node: KGNode = {
            id: `${nodeType}-${slugify(label)}-${Date.now()}`,
            type: nodeType,
            label,
            description: body.slice(0, 500),
            confidence: frontmatter.confidence ?? 0.6,
            status: 'proposed',
            source: 'obsidian',
            linkedEntities: resolvedLinks,
            tags: frontmatter.tags ?? [],
            createdAt: now,
            updatedAt: now,
            sourceNoteId: notePath,
            lastSyncedAt: now,
          };

          newNodes.push(node);
          result.nodesCreated++;
        } catch (err) {
          result.errors.push(`Failed to read ${notePath}: ${String(err)}`);
        }
      }
    } catch (err) {
      result.errors.push(`Failed to search ${folder}: ${String(err)}`);
    }
  }

  // Batch add all nodes at once
  if (newNodes.length > 0) {
    useKGStore.getState().bulkAddNodes(newNodes);
  }

  return result;
}

export async function exportToVault(nodeIds?: string[]): Promise<ExportResult> {
  const result: ExportResult = { notesCreated: 0, errors: [] };

  const allNodes = useKGStore.getState().nodes;
  const nodesToExport = allNodes.filter((n) => {
    if (n.status !== 'confirmed') return false;
    if (n.source === 'obsidian') return false;
    if (nodeIds && !nodeIds.includes(n.id)) return false;
    return true;
  });

  for (const node of nodesToExport) {
    const targetPath = `Priaxis/KG/${node.type}/${node.label}.md`;

    const relatedLinks = node.linkedEntities
      .map((e) => {
        const linked = allNodes.find((n2) => n2.id === e);
        return linked ? `- [[${linked.label}]]` : null;
      })
      .filter(Boolean)
      .join('\n');

    const content = [
      '---',
      `type: ${node.type}`,
      `confidence: ${node.confidence}`,
      `tags: [${node.tags.join(', ')}]`,
      `kg_node_id: ${node.id}`,
      '---',
      '',
      `# ${node.label}`,
      '',
      node.description,
      relatedLinks ? '\n## Related\n' + relatedLinks : '',
    ].join('\n');

    try {
      await mcpClient.callTool('create_note', {
        path: targetPath,
        content,
      });
      result.notesCreated++;
      useKGStore.getState().updateNode(node.id, { lastSyncedAt: new Date().toISOString() });
    } catch (err) {
      result.errors.push(`Failed to export ${node.label}: ${String(err)}`);
    }
  }

  return result;
}
