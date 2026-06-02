import styled, { css } from 'styled-components';
import type { Quadrant } from '../../../lib/task-quadrant';

const QUADRANT_COLORS: Record<Quadrant, string> = {
  1: '#dc322f', // red — Q1 must do first
  2: '#6c71c4', // purple — Q2 schedule
  3: '#b58900', // gold — Q3 delegate
  4: '#93a1a1', // muted — Q4 (badge omitted by default)
};

export const QuadrantBadge = styled.span<{ $q: Quadrant }>`
  display: inline-flex;
  align-items: center;
  margin-right: 6px;
  padding: 1px 6px;
  border-radius: 6px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 700;
  letter-spacing: 0.02em;
  color: ${({ $q }) => QUADRANT_COLORS[$q]};
  border: 1px solid ${({ $q }) => QUADRANT_COLORS[$q]};
  background: ${({ $q }) => `${QUADRANT_COLORS[$q]}1f`};
  white-space: nowrap;
  flex-shrink: 0;
`;

export const TitleColumn = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;

  /* When the card has room (list view), put the category badge / time hint
     inline next to the title instead of stacking them below it. */
  @container task-card (min-width: 600px) {
    flex-direction: row;
    align-items: center;
    gap: 8px;
  }
`;

export const TaskMeta = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
`;

// Matches the design kit's `.b.b-xs.b-cat-*` spec: 10px font, tight
// padding, soft 50%-alpha border, 12%-alpha tint. Smaller and subtler
// than the original sm pill — meant to live inside dense task rows.
export const CategoryBadge = styled.span<{ $color: string }>`
  display: inline-flex;
  align-items: center;
  padding: 0 5px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  line-height: 1.5;
  font-weight: 500;
  border-radius: 6px;
  border: 1px solid ${({ $color }) => `${$color}80`};
  color: ${({ $color }) => $color};
  background: ${({ $color }) => `${$color}1f`};
  white-space: nowrap;
`;

export const TimeHint = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  white-space: nowrap;
`;

export const CardWrapper = styled.div<{ $completed: boolean; $overdue: boolean }>`
  /* Container query root — the card adapts its inner layout based on its
     OWN width, not the viewport. In the Eisenhower / Effort grids the
     card is ~285px and falls back to the stacked layout; in the full-
     width list view it's ~700px+ and flips to a single-row layout. */
  container-type: inline-size;
  container-name: task-card;

  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 8px;
  padding: 8px 10px;
  transition: all 0.15s ease;
  position: relative;

  ${({ $overdue }) =>
    $overdue &&
    css`
      border-left: 3px solid ${({ theme }) => theme.colors.status.danger.border};
    `}

  ${({ $completed }) =>
    $completed &&
    css`
      opacity: 0.6;
      background: ${({ theme }) => theme.colors.bg.tertiary};
    `}

  &:hover {
    box-shadow: ${({ theme }) => theme.shadows.sm};
  }
`;

export const TaskHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

export const Checkbox = styled.button<{ $checked: boolean }>`
  width: 18px;
  height: 18px;
  min-width: 18px;
  border-radius: 4px;
  border: 2px solid ${({ theme, $checked }) =>
    $checked ? theme.colors.accent.green : theme.colors.border.secondary};
  background: ${({ theme, $checked }) =>
    $checked ? theme.colors.accent.green : 'transparent'};
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
  color: white;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  padding: 0;

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.green};
    background: ${({ theme, $checked }) =>
    $checked ? theme.colors.accent.green : 'rgba(16, 185, 129, 0.1)'};
  }
`;

export const TaskTitle = styled.h4<{ $completed: boolean }>`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
  line-height: 1.3;
  color: ${({ theme }) => theme.colors.text.primary};
  cursor: pointer;

  ${({ $completed }) =>
    $completed &&
    css`
      text-decoration: line-through;
      opacity: 0.7;
      color: ${({ theme }) => theme.colors.text.tertiary};
    `}

  &:hover {
    color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

export const PomodoroCount = styled.span`
  background: ${({ theme }) => theme.colors.accent.red};
  color: white;
  padding: 2px 8px;
  border-radius: 12px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
`;

export const QuickPomodoroButton = styled.button`
  padding: 4px 8px;
  border: none;
  border-radius: 6px;
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;

  &:hover {
    background: rgba(239, 68, 68, 0.2);
    transform: scale(1.05);
  }
`;

export const PinButton = styled.button<{ $pinned: boolean }>`
  padding: 2px 4px;
  border: none;
  border-radius: 4px;
  background: ${({ $pinned }) => $pinned ? 'rgba(251, 191, 36, 0.2)' : 'transparent'};
  color: ${({ $pinned }) => $pinned ? '#f59e0b' : '#9ca3af'};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(251, 191, 36, 0.2);
    color: #f59e0b;
  }
`;

export const CollapseButton = styled.button`
  background: none;
  border: none;
  color: ${({ theme }) => theme.colors.text.tertiary};
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  padding: 2px 6px;
  white-space: nowrap;
  border-radius: 4px;
  transition: all 0.2s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bg.tertiary};
    color: ${({ theme }) => theme.colors.text.secondary};
  }
`;

export const Description = styled.p`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
  margin: 4px 0 6px;
  font-style: italic;
  line-height: 1.5;
  white-space: pre-wrap;
`;

export const LinkBadge = styled.span`
  display: inline-block;
  padding: 4px 10px;
  background: ${({ theme }) => theme.colors.card.purple.bg};
  border: 1px solid ${({ theme }) => theme.colors.accent.purple};
  border-radius: 6px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.primary};
  margin-bottom: 8px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.accent.purple};
    color: white;
  }
`;

/**
 * Slot that renders the link picker INLINE next to title + category
 * badge in the wide list view. Hidden in the narrow matrix views,
 * where the link picker uses its own row below the checklist.
 */
export const InlineLinkSlot = styled.span`
  display: none;
  @container task-card (min-width: 600px) {
    display: contents;
  }
`;

/**
 * Inverse: the standalone-row link picker. Visible by default; hidden
 * in the wide list view because the InlineLinkSlot above takes over.
 */
export const RowLinkSlot = styled.span`
  display: contents;
  @container task-card (min-width: 600px) {
    display: none;
  }
`;

export const LinkSelect = styled.select`
  display: inline-block;
  max-width: 160px;
  text-overflow: ellipsis;
  /* Match CategoryBadge typography so the link button sits visually
     alongside the value badge as a peer chip. */
  padding: 0 5px;
  background: ${({ theme }) => theme.colors.card.purple.bg};
  border: 1px solid ${({ theme }) => theme.colors.accent.purple};
  border-radius: 6px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  line-height: 1.5;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.text.primary};
  margin-bottom: 8px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.accent.purple};
    color: white;
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

export const SmallBadge = styled.span<{ $bg?: string; $border?: string }>`
  padding: 2px 8px;
  background: ${({ $bg, theme }) => $bg || theme.colors.bg.tertiary};
  border: 1px solid ${({ $border, theme }) => $border || theme.colors.border.primary};
  border-radius: 10px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.primary};
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    opacity: 0.8;
  }
`;

export const DeadlineText = styled.div<{ $urgent?: boolean }>`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  margin-top: 8px;
  color: ${({ theme, $urgent }) =>
    $urgent ? theme.colors.status.danger.text : theme.colors.text.tertiary};
  ${({ $urgent }) =>
    $urgent &&
    css`
      font-weight: 600;
    `}
`;

export const ActionRow = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

export const ActionButton = styled.button<{ $variant?: 'danger' | 'warning' | 'info' }>`
  padding: 4px 8px;
  border: none;
  border-radius: 4px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  cursor: pointer;
  transition: all 0.2s ease;
  background: ${({ theme, $variant }) => {
    switch ($variant) {
      case 'danger':
        return 'rgba(239, 68, 68, 0.1)';
      case 'warning':
        return 'rgba(251, 191, 36, 0.1)';
      default:
        return theme.colors.bg.tertiary;
    }
  }};
  color: ${({ theme, $variant }) => {
    switch ($variant) {
      case 'danger':
        return theme.colors.status.danger.text;
      case 'warning':
        return theme.colors.status.warning.text;
      default:
        return theme.colors.text.secondary;
    }
  }};

  &:hover {
    transform: translateY(-1px);
    opacity: 0.9;
  }
`;

export const QuickEditRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

export const QuickEditGroup = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
`;

/**
 * Wraps the two quick-edit rows (importance+effort+type, deadline). Stacks
 * vertically in narrow cards (Eisenhower / Effort grids, ~285px) and
 * collapses to a single row in wide cards (list view, 600px+). The link
 * picker stays above on its own row, and the action buttons stay below
 * on their own row — only the quick-edit controls share this line.
 */
export const ControlsRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 6px;

  @container task-card (min-width: 600px) {
    flex-direction: row;
    align-items: center;
    flex-wrap: nowrap;
    gap: 12px;

    & > ${QuickEditRow} {
      margin-top: 0;
      padding-top: 0;
      border-top: none;
      flex-wrap: nowrap;
      flex-shrink: 0;
    }

    /* Stop the deadline / effort / type groups from wrapping internally
       when the card is wide enough to hold them at natural size. */
    & ${QuickEditGroup} {
      flex-wrap: nowrap;
    }
  }
`;

export const QuickEditLabel = styled.label`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  cursor: pointer;
  white-space: nowrap;
`;

export const QuickEditSelect = styled.select`
  padding: 2px 6px;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 6px;
  background: ${({ theme }) => theme.colors.input.bg};
  color: ${({ theme }) => theme.colors.input.text};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

export const ChecklistContainer = styled.div`
  margin-bottom: 16px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  padding: 10px;
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

export const ChecklistTitle = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.secondary};
  margin-bottom: 8px;
`;

export const ChecklistItems = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

export const ChecklistItemLabel = styled.label`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  cursor: pointer;
  margin-top: 3px;
`;

export const ChecklistItemText = styled.span<{ $completed: boolean }>`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme, $completed }) =>
    $completed ? theme.colors.text.tertiary : theme.colors.text.primary};
  text-decoration: ${({ $completed }) => ($completed ? 'line-through' : 'none')};
  line-height: 1.4;
`;
