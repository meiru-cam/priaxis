import type { KGNode, KGEdge, KGState } from './types';

const DEFAULT_MAX_RESULTS = 20;

export function kgSearch(
  state: KGState,
  params: { query: string; maxResults?: number },
): KGNode[] {
  const q = params.query.toLowerCase();
  const max = params.maxResults ?? DEFAULT_MAX_RESULTS;
  return state.nodes
    .filter((n) => n.status !== 'rejected')
    .filter(
      (n) =>
        n.label.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q)),
    )
    .slice(0, max);
}

export function kgGetValues(
  state: KGState,
  params: { minConfidence?: number },
): KGNode[] {
  const minConf = params.minConfidence ?? 0;
  return state.nodes.filter(
    (n) => n.type === 'value' && n.status === 'confirmed' && n.confidence >= minConf,
  );
}

export function kgGetPatterns(
  state: KGState,
  params: { days?: number; category?: string },
): KGNode[] {
  const now = Date.now();
  const cutoff = params.days != null ? now - params.days * 86_400_000 : 0;
  return state.nodes
    .filter((n) => n.type === 'pattern' && n.status !== 'rejected')
    .filter((n) => new Date(n.updatedAt).getTime() >= cutoff)
    .filter(
      (n) => !params.category || n.tags.some((t) => t.toLowerCase() === params.category!.toLowerCase()),
    );
}

export function kgGetGoals(
  state: KGState,
  params: { status?: 'proposed' | 'confirmed' },
): KGNode[] {
  return state.nodes.filter(
    (n) => n.type === 'goal' && n.status !== 'rejected' && (!params.status || n.status === params.status),
  );
}

export function kgGetRelated(
  state: KGState,
  params: { entityId: string; depth?: number; maxResults?: number },
): KGNode[] {
  const { entityId, depth = 1, maxResults = DEFAULT_MAX_RESULTS } = params;
  const linkedByEntity = state.nodes.filter(
    (n) => n.status !== 'rejected' && n.linkedEntities.includes(entityId),
  );
  const visited = new Set<string>();
  let frontier = new Set<string>([entityId]);
  for (let d = 0; d < depth; d++) {
    const nextFrontier = new Set<string>();
    for (const nodeId of frontier) {
      for (const edge of state.edges) {
        if (edge.source === nodeId && !visited.has(edge.target)) nextFrontier.add(edge.target);
        if (edge.target === nodeId && !visited.has(edge.source)) nextFrontier.add(edge.source);
      }
    }
    for (const id of frontier) visited.add(id);
    frontier = nextFrontier;
  }
  for (const id of frontier) visited.add(id);
  visited.delete(entityId);
  const resultIds = new Set([...visited, ...linkedByEntity.map((n) => n.id)]);
  return state.nodes
    .filter((n) => resultIds.has(n.id) && n.status !== 'rejected')
    .slice(0, maxResults);
}

export function kgGetTimeline(
  state: KGState,
  params: { from: string; to: string },
): KGNode[] {
  const fromMs = new Date(params.from).getTime();
  const toMs = new Date(params.to).getTime();

  return state.nodes
    .filter((n) => n.status !== 'rejected')
    .filter((n) => {
      const updated = new Date(n.updatedAt).getTime();
      const created = new Date(n.createdAt).getTime();
      return (updated >= fromMs && updated <= toMs) || (created >= fromMs && created <= toMs);
    });
}

export function kgGetEdges(
  state: KGState,
  params: { nodeId: string; type?: KGEdge['type'] },
): KGEdge[] {
  return state.edges.filter(
    (edge) =>
      (edge.source === params.nodeId || edge.target === params.nodeId) &&
      (!params.type || edge.type === params.type),
  );
}
