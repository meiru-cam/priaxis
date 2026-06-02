import { useState } from 'react';
import styled from 'styled-components';
import { useKGStore } from '../../../stores';
import { Button, Badge } from '../../../components/ui';
import type { KGNode, KGNodeType } from '../../../lib/kg/types';
import { useTranslation } from '../../../lib/i18n/useTranslation';

const Panel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const ProposalCard = styled.div`
  background: ${({ theme }) => theme.colors.bg.secondary};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 10px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const CardHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const NodeLabel = styled.h4`
  margin: 0;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Description = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
  line-height: 1.5;
`;

const MetaRow = styled.div`
  display: flex;
  gap: 10px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const ActionRow = styled.div`
  display: flex;
  gap: 8px;
`;

const EditInput = styled.input`
  width: 100%;
  padding: 8px 12px;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 6px;
  background: ${({ theme }) => theme.colors.bg.primary};
  color: ${({ theme }) => theme.colors.text.primary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 40px 20px;
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-size: ${({ theme }) => theme.typography.sizes.base};
`;

interface KGReviewPanelProps {
  filterType?: KGNodeType;
}

export function KGReviewPanel({ filterType }: KGReviewPanelProps = {}) {
  const { t } = useTranslation();
  const nodes = useKGStore((s) => s.nodes);
  const confirmNode = useKGStore((s) => s.confirmNode);
  const rejectNode = useKGStore((s) => s.rejectNode);
  const editAndConfirm = useKGStore((s) => s.editAndConfirm);

  const proposed = nodes.filter((n) =>
    n.status === 'proposed' && (filterType === undefined || n.type === filterType),
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');

  function startEdit(node: KGNode) {
    setEditingId(node.id);
    setEditLabel(node.label);
  }

  function handleEditConfirm(id: string) {
    editAndConfirm(id, { label: editLabel });
    setEditingId(null);
  }

  if (proposed.length === 0) {
    return (
      <Panel>
        <EmptyState>{t('kg.review.empty_state')}</EmptyState>
      </Panel>
    );
  }

  return (
    <Panel>
      {proposed.map((node) => (
        <ProposalCard key={node.id}>
          <CardHeader>
            {editingId === node.id ? (
              <EditInput
                value={editLabel}
                onChange={(e) => setEditLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                  if (e.key === 'Enter') handleEditConfirm(node.id);
                }}
                autoFocus
              />
            ) : (
              <NodeLabel>{node.label}</NodeLabel>
            )}
            <Badge variant="warning" size="sm">{node.type}</Badge>
          </CardHeader>
          <Description>{node.description}</Description>
          <MetaRow>
            <span>{t('kg.review.meta_confidence', { value: (node.confidence * 100).toFixed(0) })}</span>
            <span>{t('kg.review.meta_source', { value: node.source })}</span>
            {node.tags.length > 0 && <span>{t('kg.review.meta_tags', { value: node.tags.join(', ') })}</span>}
          </MetaRow>
          <ActionRow>
            {editingId === node.id ? (
              <>
                <Button variant="success" size="sm" onClick={() => handleEditConfirm(node.id)}>{t('kg.review.btn_save_confirm')}</Button>
                <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>{t('kg.review.btn_cancel')}</Button>
              </>
            ) : (
              <>
                <Button variant="success" size="sm" onClick={() => confirmNode(node.id)}>{t('kg.review.btn_confirm')}</Button>
                <Button variant="danger" size="sm" onClick={() => rejectNode(node.id)}>{t('kg.review.btn_reject')}</Button>
                <Button variant="ghost" size="sm" onClick={() => startEdit(node)}>{t('kg.review.btn_edit')}</Button>
              </>
            )}
          </ActionRow>
        </ProposalCard>
      ))}
    </Panel>
  );
}
