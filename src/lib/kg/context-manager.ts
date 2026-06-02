import type { KGNode, KGState, ContextConfig } from './types';
import { DEFAULT_CONTEXT_CONFIG } from './types';

/**
 * Returns the "always" tier: confirmed values + confirmed goals.
 * These are included in every agent's system prompt.
 */
export function buildAlwaysContext(state: KGState): KGNode[] {
  return state.nodes.filter(
    (n) =>
      n.status === 'confirmed' &&
      (n.type === 'value' || n.type === 'goal'),
  );
}

/**
 * Returns scored, ranked nodes matching a topic query.
 * Combines recency and relevance (tag match) scores.
 */
export function buildScoredContext(
  state: KGState,
  topic: string,
  config: ContextConfig = DEFAULT_CONTEXT_CONFIG,
): KGNode[] {
  const { maxNodes, timeWindow, recencyWeight, relevanceWeight } = config;
  const now = Date.now();
  const windowMs = timeWindow * 86_400_000;
  const topicLower = topic.toLowerCase();

  const scored = state.nodes
    .filter((n) => n.status !== 'rejected')
    .map((n) => {
      const tagMatch = n.tags.some((t) => t.toLowerCase().includes(topicLower));
      const labelMatch = n.label.toLowerCase().includes(topicLower);
      const relevance = tagMatch ? 1.0 : labelMatch ? 0.7 : 0;
      const age = now - new Date(n.updatedAt).getTime();
      const recency = Math.max(0, 1 - age / windowMs);
      const score = relevance * relevanceWeight + recency * recencyWeight;
      return { node: n, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxNodes);

  return scored.map((entry) => entry.node);
}

/**
 * Formats a list of KG nodes into a compact text summary for injection
 * into an agent's system prompt.
 */
export function formatContextForPrompt(nodes: KGNode[]): string {
  if (nodes.length === 0) return '';
  const lines = nodes.map(
    (n) => `- [${n.type}] ${n.label} (confidence: ${n.confidence}): ${n.description}`,
  );
  return `## Your Knowledge Graph Context\n\n${lines.join('\n')}`;
}
