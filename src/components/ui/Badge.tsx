/**
 * Badge Component
 * Variants: active, paused, completed, success, warning, danger, info, default
 * Sizes: sm, md, lg
 */

import styled, { css } from 'styled-components';
import { useTranslation } from '../../lib/i18n/useTranslation';

type BadgeVariant = 'active' | 'paused' | 'completed' | 'success' | 'warning' | 'danger' | 'info' | 'default';
type BadgeSize = 'sm' | 'md' | 'lg';

interface BadgeProps {
  variant?: BadgeVariant;
  size?: BadgeSize;
  children: React.ReactNode;
  className?: string;
}

const sizeStyles = {
  sm: css`
    padding: 2px 8px;
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    border-radius: 8px;
  `,
  md: css`
    padding: 4px 12px;
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    border-radius: 12px;
  `,
  lg: css`
    padding: 6px 16px;
    font-size: ${({ theme }) => theme.typography.sizes.base};
    border-radius: 14px;
  `,
};

const variantStyles = {
  active: css`
    background: ${({ theme }) => theme.colors.badge.active.bg};
    color: ${({ theme }) => theme.colors.badge.active.text};
    border-color: ${({ theme }) => theme.colors.badge.active.border};
  `,
  paused: css`
    background: ${({ theme }) => theme.colors.badge.paused.bg};
    color: ${({ theme }) => theme.colors.badge.paused.text};
    border-color: ${({ theme }) => theme.colors.badge.paused.border};
  `,
  completed: css`
    background: ${({ theme }) => theme.colors.badge.completed.bg};
    color: ${({ theme }) => theme.colors.badge.completed.text};
    border-color: ${({ theme }) => theme.colors.badge.completed.border};
  `,
  success: css`
    background: ${({ theme }) => theme.colors.badge.success.bg};
    color: ${({ theme }) => theme.colors.badge.success.text};
    border-color: ${({ theme }) => theme.colors.badge.success.border};
  `,
  warning: css`
    background: ${({ theme }) => theme.colors.badge.warning.bg};
    color: ${({ theme }) => theme.colors.badge.warning.text};
    border-color: ${({ theme }) => theme.colors.badge.warning.border};
  `,
  danger: css`
    background: ${({ theme }) => theme.colors.badge.danger.bg};
    color: ${({ theme }) => theme.colors.badge.danger.text};
    border-color: ${({ theme }) => theme.colors.badge.danger.border};
  `,
  info: css`
    background: ${({ theme }) => theme.colors.badge.info.bg};
    color: ${({ theme }) => theme.colors.badge.info.text};
    border-color: ${({ theme }) => theme.colors.badge.info.border};
  `,
  default: css`
    background: ${({ theme }) => theme.colors.bg.tertiary};
    color: ${({ theme }) => theme.colors.text.secondary};
    border-color: ${({ theme }) => theme.colors.border.primary};
  `,
};

const StyledBadge = styled.span<{ $variant: BadgeVariant; $size: BadgeSize }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 500;
  border: 1px solid;
  white-space: nowrap;

  ${({ $size }) => sizeStyles[$size]}
  ${({ $variant }) => variantStyles[$variant]}
`;

export function Badge({
  variant = 'default',
  size = 'md',
  children,
  className,
}: BadgeProps) {
  return (
    <StyledBadge $variant={variant} $size={size} className={className}>
      {children}
    </StyledBadge>
  );
}

// Status badge with icon support
interface StatusBadgeProps extends BadgeProps {
  icon?: React.ReactNode;
}

export function StatusBadge({ icon, children, ...props }: StatusBadgeProps) {
  return (
    <Badge {...props}>
      {icon}
      {children}
    </Badge>
  );
}

// Importance badge (binary: important or normal)
interface ImportanceBadgeProps {
  important: boolean;
  size?: BadgeSize;
  showLabel?: boolean;
}

export function ImportanceBadge({ important, size = 'sm', showLabel = true }: ImportanceBadgeProps) {
  const { t } = useTranslation();
  return (
    <Badge variant={important ? 'danger' : 'info'} size={size}>
      {showLabel ? t(important ? 'task.important_yes' : 'task.important_no') : (important ? 'I' : 'N')}
    </Badge>
  );
}

// Effort badge
type EffortLevel = 'high' | 'medium' | 'low';

interface EffortBadgeProps {
  level: EffortLevel;
  size?: BadgeSize;
}

export function EffortBadge({ level, size = 'sm' }: EffortBadgeProps) {
  const { t } = useTranslation();
  return (
    <Badge variant="default" size={size}>
      {t(`badge.effort.${level}`)}
    </Badge>
  );
}

// Task type badge
type TaskType = 'creative' | 'tax' | 'maintenance';

const taskTypeVariants: Record<TaskType, BadgeVariant> = {
  creative: 'success',
  tax: 'info',
  maintenance: 'warning',
};

interface TaskTypeBadgeProps {
  type: TaskType;
  size?: BadgeSize;
}

export function TaskTypeBadge({ type, size = 'sm' }: TaskTypeBadgeProps) {
  const { t } = useTranslation();
  return (
    <Badge variant={taskTypeVariants[type]} size={size}>
      {t(`badge.task_type.${type}`)}
    </Badge>
  );
}

// Quest status badge
type QuestStatus = 'active' | 'paused' | 'completed' | 'abandoned';

const questStatusVariants: Record<QuestStatus, BadgeVariant> = {
  active: 'active',
  paused: 'paused',
  completed: 'completed',
  abandoned: 'danger',
};

interface QuestStatusBadgeProps {
  status: QuestStatus;
  size?: BadgeSize;
}

export function QuestStatusBadge({ status, size = 'sm' }: QuestStatusBadgeProps) {
  const { t } = useTranslation();
  return (
    <Badge variant={questStatusVariants[status]} size={size}>
      {t(`badge.quest_status.${status}`)}
    </Badge>
  );
}

export default Badge;
