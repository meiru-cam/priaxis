import styled from 'styled-components';
import type { MainQuest } from '../../../types/task';

interface QuestRowProps {
  quest: MainQuest;
  categoryColor: string;
  onClick?: (quest: MainQuest) => void;
}

const RowButton = styled.button<{ $color: string; $status: string }>`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-left: 3px solid ${({ $color }) => $color};
  border-radius: 8px;
  color: ${({ theme }) => theme.colors.text.primary};
  font-family: inherit;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;
  text-align: left;
  opacity: ${({ $status }) => ($status === 'completed' ? 0.6 : 1)};
  transition: border-color 0.15s ease, background 0.15s ease;

  &:hover {
    border-color: #8b5cf6;
  }
`;

const Icon = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  min-width: 18px;
`;

const Title = styled.span`
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ProgressMini = styled.span<{ $color: string }>`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 600;
  color: ${({ $color }) => $color};
  white-space: nowrap;
`;

export function QuestRow({ quest, categoryColor, onClick }: QuestRowProps) {
  return (
    <RowButton
      type="button"
      $color={categoryColor}
      $status={quest.status}
      onClick={() => onClick?.(quest)}
      title={onClick ? 'Edit quest' : undefined}
    >
      <Icon>{quest.status === 'completed' ? '✅' : '⚔️'}</Icon>
      <Title>{quest.title}</Title>
      <ProgressMini $color={categoryColor}>{quest.progress ?? 0}%</ProgressMini>
    </RowButton>
  );
}
