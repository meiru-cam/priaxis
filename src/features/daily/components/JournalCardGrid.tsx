/**
 * JournalCardGrid — generic 3-card dashed-tile grid used by Successes,
 * Gratitude, and Adventures sections of the daily journal modal.
 */

import styled from 'styled-components';
import { ImeSafeTextareaBase } from '../../../components/ui';
import { MODAL_DESIGN_TOKENS } from '../../../styles/modalFormTokens';

const Column = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const ColumnHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 2px;
`;

const ColumnTitle = styled.h4`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
  margin: 0;
`;

const AiTag = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: ${({ theme }) => theme.colors.accent.primary}22;
  color: ${({ theme }) => theme.colors.accent.primary};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 600;
  letter-spacing: 0.03em;
`;

const Card = styled.div<{ $hasContent: boolean; $aiHint?: boolean }>`
  background: ${({ theme, $aiHint, $hasContent }) =>
    $aiHint ? `${theme.colors.accent.primary}0d` :
    $hasContent ? theme.colors.bg.card : theme.colors.bg.secondary};
  border: 1.5px dashed ${({ theme, $hasContent }) =>
    $hasContent ? theme.colors.accent.primary : theme.colors.border.secondary};
  border-radius: ${MODAL_DESIGN_TOKENS.field.controlRadius};
  padding: 6px 8px;
  min-height: 44px;
  display: flex;
  align-items: flex-start;
  gap: 6px;
  transition: border-color 0.2s, background 0.2s;

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.primary};
  }
`;

const Label = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 700;
  color: ${({ theme }) => theme.colors.accent.primary};
  margin-top: 3px;
  flex: 0 0 auto;
  line-height: 1;
`;

const Input = styled(ImeSafeTextareaBase)`
  width: 100%;
  min-height: 30px;
  padding: 0;
  border: none;
  background: transparent;
  color: ${({ theme }) => theme.colors.text.primary};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  line-height: 1.3;
  resize: none;

  &:focus { outline: none; }
  &::placeholder { color: ${({ theme }) => theme.colors.text.tertiary}; }
`;

interface CardItem {
  content: string;
}

interface Props {
  title: string;
  cardLabel: (oneBasedIndex: number) => string;
  placeholder: (zeroBasedIndex: number) => string;
  items: CardItem[];
  onUpdate: (zeroBasedIndex: number, content: string) => void;
  aiPrefill?: boolean;
  idPrefix: string;
  cardTestId?: string;
}

export function JournalCardGrid({
  title,
  cardLabel,
  placeholder,
  items,
  onUpdate,
  aiPrefill,
  idPrefix,
  cardTestId,
}: Props) {
  return (
    <Column>
      <ColumnHeader>
        <ColumnTitle>{title}</ColumnTitle>
        {aiPrefill && <AiTag>AI</AiTag>}
      </ColumnHeader>
      {items.map((item, i) => (
        <Card
          key={i}
          $hasContent={!!item.content.trim()}
          $aiHint={aiPrefill && !!item.content.trim()}
          data-testid={cardTestId}
        >
          <Label>{cardLabel(i + 1)}</Label>
          <Input
            id={`${idPrefix}-${i}`}
            name={`${idPrefix}-${i}`}
            value={item.content}
            onChange={(e) => onUpdate(i, e.target.value)}
            placeholder={placeholder(i)}
            aria-label={`${title} ${i + 1}`}
          />
        </Card>
      ))}
    </Column>
  );
}
