import styled from 'styled-components';
import { useKGStore } from '../../../stores';
import { Badge } from '../../../components/ui';
import type { KGNodeType } from '../../../lib/kg/types';

const Panel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const TypeSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const TypeHeader = styled.h3`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  color: ${({ theme }) => theme.colors.text.primary};
  text-transform: capitalize;
`;

const NodeRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 14px;
  background: ${({ theme }) => theme.colors.bg.secondary};
  border-radius: 8px;
`;

const NodeInfo = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const NodeName = styled.span`
  font-weight: 500;
  color: ${({ theme }) => theme.colors.text.primary};
  overflow-wrap: anywhere;
`;

const NodeDesc = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

const ConfidenceBar = styled.div<{ $value: number }>`
  width: 50px;
  height: 6px;
  border-radius: 3px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  position: relative;
  &::after {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    height: 100%;
    width: ${({ $value }) => $value * 100}%;
    border-radius: 3px;
    background: ${({ theme }) => theme.colors.accent.purple};
  }
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 40px 20px;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const TYPE_ORDER: KGNodeType[] = ['value', 'goal', 'belief', 'pattern', 'skill'];

export function KGBrowserPanel() {
  const nodes = useKGStore((s) => s.nodes);
  const edges = useKGStore((s) => s.edges);

  const confirmed = nodes.filter((n) => n.status === 'confirmed');

  if (confirmed.length === 0) {
    return <EmptyState>No confirmed KG nodes yet.</EmptyState>;
  }

  const grouped = TYPE_ORDER
    .map((type) => ({
      type,
      nodes: confirmed.filter((n) => n.type === type),
    }))
    .filter((g) => g.nodes.length > 0);

  return (
    <Panel>
      {grouped.map((group) => (
        <TypeSection key={group.type}>
          <TypeHeader>
            {group.type}s ({group.nodes.length})
          </TypeHeader>
          {group.nodes.map((node) => {
            const edgeCount = edges.filter(
              (e) => e.source === node.id || e.target === node.id,
            ).length;
            return (
              <NodeRow key={node.id}>
                <NodeInfo>
                  <NodeName>{node.label}</NodeName>
                  <NodeDesc>{node.description}</NodeDesc>
                </NodeInfo>
                {edgeCount > 0 && (
                  <Badge variant="info" size="sm">{edgeCount} edges</Badge>
                )}
                <ConfidenceBar $value={node.confidence} title={`Confidence: ${(node.confidence * 100).toFixed(0)}%`} />
              </NodeRow>
            );
          })}
        </TypeSection>
      ))}
    </Panel>
  );
}
