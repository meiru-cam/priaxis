import type { KGNode } from '../kg/types';

export function formatKnownPatternsBlock(nodes: KGNode[], max = 6): string {
  const confirmed = nodes
    .filter((n) => n.type === 'pattern' && n.status === 'confirmed')
    .slice(0, max);
  if (confirmed.length === 0) return '';
  const lines = confirmed.map((n) => {
    const firstLine = (n.description || '').split('\n')[0].trim();
    return `- ${n.label}${firstLine ? ': ' + firstLine : ''}`;
  });
  return `\n\n## Known patterns about you\n${lines.join('\n')}`;
}
