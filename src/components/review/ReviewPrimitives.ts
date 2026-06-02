/**
 * ReviewPrimitives
 * Shared styled-components for review modals (Task, Quest, Chapter)
 * Covers three phases: review, analyzing, and result.
 */

import styled, { keyframes } from 'styled-components';

// ==================== Review Phase ====================

export const ReviewContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

/** Generic info card at the top of review modals (task / quest / chapter info). */
export const ReviewInfoCard = styled.div`
  background: ${({ theme }) => theme.colors.card.purple.bg};
  border: 1px solid ${({ theme }) => theme.colors.accent.purple};
  border-radius: 10px;
  padding: 16px;
`;

export const ReviewInfoTitle = styled.h4`
  margin: 0 0 8px;
  color: ${({ theme }) => theme.colors.text.primary};
`;

export const ReviewInfoMeta = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
`;

export const ReviewMetaItem = styled.span`
  display: flex;
  align-items: center;
  gap: 4px;
`;

export const ReviewInfoDescription = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
  font-style: italic;
`;

export const MetricGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;

  input {
    min-width: 0;
    box-sizing: border-box;
  }
`;

export const MetricLabel = styled.label`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
  color: ${({ theme }) => theme.colors.text.secondary};
`;

export const MetricsRow = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;

  @media (max-width: 980px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
`;

// ==================== Satisfaction ====================

export const SatisfactionGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

export const SatisfactionButtons = styled.div`
  display: flex;
  gap: 8px;
`;

export const SatisfactionButton = styled.button<{ $selected: boolean }>`
  flex: 1;
  padding: 12px 8px;
  border: 2px solid ${({ $selected, theme }) =>
        $selected ? theme.colors.accent.purple : theme.colors.border.secondary};
  border-radius: 10px;
  background: ${({ $selected, theme }) =>
        $selected ? theme.colors.card.purple.bg : 'transparent'};
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
    background: ${({ theme }) => theme.colors.card.purple.bg};
  }

  span:first-child {
    font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  }

  span:last-child {
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    color: ${({ theme }) => theme.colors.text.secondary};
  }
`;

export const QuoteBox = styled.div`
  background: linear-gradient(135deg, rgba(168, 85, 247, 0.1), rgba(59, 130, 246, 0.1));
  border-left: 4px solid ${({ theme }) => theme.colors.accent.purple};
  border-radius: 0 10px 10px 0;
  padding: 16px;
  font-style: italic;
  color: ${({ theme }) => theme.colors.text.secondary};
`;

export const ReviewButtonRow = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 8px;
`;

// ==================== Analyzing Phase ====================

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
`;

export const AnalyzingContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
  gap: 20px;
`;

export const AnalyzingIcon = styled.div`
  font-size: 3rem;
  animation: ${pulse} 1.5s ease-in-out infinite;
`;

export const AnalyzingText = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.lg};
  color: ${({ theme }) => theme.colors.text.secondary};
  text-align: center;
`;

export const AnalyzingProgressBar = styled.div`
  width: 100%;
  max-width: 300px;
  height: 6px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 3px;
  overflow: hidden;
`;

export const AnalyzingProgressFill = styled.div<{ $progress: number }>`
  height: 100%;
  width: ${({ $progress }) => $progress}%;
  background: linear-gradient(90deg, #8b5cf6, #3b82f6);
  border-radius: 3px;
  transition: width 0.3s ease;
`;

// ==================== Result Phase ====================

export const ResultContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

export const ResultSection = styled.div`
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 10px;
  padding: 16px;
`;

export const ResultTitle = styled.h4`
  margin: 0 0 12px;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  color: ${({ theme }) => theme.colors.text.primary};
  display: flex;
  align-items: center;
  gap: 8px;
`;

export const ResultText = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  color: ${({ theme }) => theme.colors.text.secondary};
  line-height: 1.6;
`;

export const ResultList = styled.ul`
  margin: 0;
  padding-left: 20px;
  color: ${({ theme }) => theme.colors.text.secondary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  line-height: 1.8;
`;

export const AffirmationBox = styled.div`
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.1), rgba(59, 130, 246, 0.1));
  border: 1px solid rgba(16, 185, 129, 0.3);
  border-radius: 10px;
  padding: 20px;
  text-align: center;
  font-size: ${({ theme }) => theme.typography.sizes.lg};
  color: ${({ theme }) => theme.colors.text.primary};
  font-style: italic;
`;
