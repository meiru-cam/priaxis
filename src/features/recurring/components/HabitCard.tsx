/**
 * HabitCard Component
 * Card for displaying a habit with check-in button
 */

import { useMemo } from 'react';
import styled from 'styled-components';
import type { Habit } from '../../../types/task';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { toDateKey } from '../../../stores/helpers/date-utils';
import { deriveHabitStats } from '../../../lib/habits/derive-habit-stats';

interface HabitCardProps {
  habit: Habit;
  onCheckIn: (id: string) => void;
  onEdit: (habit: Habit) => void;
  onDelete: (id: string) => void;
  onArchive: (id: string) => void;
  onRestore?: (id: string) => void;
  isArchived?: boolean;
  compact?: boolean;
}

const Card = styled.div<{ $completed: boolean; $compact: boolean }>`
  background: ${({ theme }) => theme.colors.bg.secondary};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: ${({ $compact }) => ($compact ? '10px' : '12px')};
  padding: ${({ $compact }) => ($compact ? '8px' : '16px')};
  transition: all 0.2s ease;
  display: flex;
  flex-direction: column;
  gap: ${({ $compact }) => ($compact ? '6px' : '12px')};
  width: 100%;
  height: 100%;
  min-height: ${({ $compact }) => ($compact ? '178px' : 'auto')};

  ${({ $completed }) =>
    $completed &&
    `
    background: rgba(16, 185, 129, 0.05);
    border-color: rgba(16, 185, 129, 0.3);
  `}

  &:hover {
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }
`;

const CardHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
`;

const HabitInfo = styled.div`
  flex: 1;
`;

const HabitTitle = styled.h3<{ $compact: boolean }>`
  margin: 0;
  font-size: ${({ $compact, theme }) => ($compact ? theme.typography.sizes.base : theme.typography.sizes.lg)};
`;

const HabitTitleButton = styled.button`
  padding: 0;
  margin: 0;
  border: none;
  background: transparent;
  font: inherit;
  color: ${({ theme }) => theme.colors.text.primary};
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  text-align: left;

  &:hover {
    color: ${({ theme }) => theme.colors.accent.gold};
  }
`;

const Emoji = styled.span<{ $compact: boolean }>`
  font-size: ${({ $compact, theme }) => ($compact ? theme.typography.sizes.lg : theme.typography.sizes.xl)};
`;

const HabitDescription = styled.p<{ $compact: boolean }>`
  margin: ${({ $compact }) => ($compact ? '2px 0 0 0' : '4px 0 0 0')};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const CheckInButton = styled.button<{ $checked: boolean; $compact: boolean }>`
  width: ${({ $compact }) => ($compact ? '40px' : '56px')};
  height: ${({ $compact }) => ($compact ? '40px' : '56px')};
  border-radius: 50%;
  border: ${({ $compact }) => ($compact ? '2px' : '3px')} solid ${({ $checked, theme }) =>
    $checked ? theme.colors.accent.green : theme.colors.border.secondary};
  background: ${({ $checked, theme }) =>
    $checked ? theme.colors.accent.green : 'transparent'};
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: ${({ $compact, theme }) => ($compact ? theme.typography.sizes.lg : theme.typography.sizes['2xl'])};

  &:hover {
    transform: scale(1.05);
    border-color: ${({ theme }) => theme.colors.accent.green};
  }

  &:active {
    transform: scale(0.95);
  }
`;

const StatsRow = styled.div<{ $compact: boolean }>`
  display: flex;
  gap: ${({ $compact }) => ($compact ? '8px' : '16px')};
  padding: ${({ $compact }) => ($compact ? '6px 0' : '12px 0')};
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

const StatItem = styled.div`
  text-align: center;
  flex: 1;
`;

const StatValue = styled.div<{ $compact: boolean }>`
  font-size: ${({ $compact, theme }) => ($compact ? theme.typography.sizes.base : theme.typography.sizes.xl)};
  font-weight: bold;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const StatLabel = styled.div<{ $compact: boolean }>`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const FrequencyBadge = styled.span<{ $compact: boolean }>`
  padding: ${({ $compact }) => ($compact ? '2px 6px' : '4px 8px')};
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 4px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const BadgeRow = styled.div<{ $compact: boolean }>`
  display: flex;
  gap: ${({ $compact }) => ($compact ? '6px' : '8px')};
  flex-wrap: wrap;
  min-height: ${({ $compact }) => ($compact ? '20px' : 'auto')};
`;

const Actions = styled.div<{ $compact: boolean }>`
  display: flex;
  gap: ${({ $compact }) => ($compact ? '6px' : '8px')};
  justify-content: flex-end;
  margin-top: auto;
`;

const ActionButton = styled.button<{ $variant?: 'danger'; $compact: boolean }>`
  padding: ${({ $compact }) => ($compact ? '4px 8px' : '6px 12px')};
  border: none;
  border-radius: 6px;
  font-size: ${({ $compact, theme }) => ($compact ? theme.typography.sizes.xs : theme.typography.sizes.sm)};
  cursor: pointer;
  transition: all 0.2s ease;
  background: ${({ theme, $variant }) =>
    $variant === 'danger' ? 'rgba(239, 68, 68, 0.1)' : theme.colors.bg.tertiary};
  color: ${({ theme, $variant }) =>
    $variant === 'danger' ? '#ef4444' : theme.colors.text.secondary};

  &:hover {
    background: ${({ theme, $variant }) =>
      $variant === 'danger' ? 'rgba(239, 68, 68, 0.2)' : theme.colors.bg.secondary};
  }
`;

const TodayProgress = styled.div<{ $compact: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ $compact }) => ($compact ? '6px' : '8px')};
  font-size: ${({ $compact, theme }) => ($compact ? theme.typography.sizes.xs : theme.typography.sizes.sm)};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const ProgressDots = styled.div`
  display: flex;
  gap: 4px;
`;

const ProgressDot = styled.div<{ $filled: boolean }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $filled, theme }) =>
    $filled ? theme.colors.accent.green : theme.colors.border.secondary};
`;

export function HabitCard({
  habit,
  onCheckIn,
  onEdit,
  onDelete,
  onArchive,
  onRestore,
  isArchived = false,
  compact = false,
}: HabitCardProps) {
  const { t } = useTranslation();
  const today = toDateKey(new Date());
  const todayEntry = habit.completionHistory[today];
  const todayCount = todayEntry?.count || 0;
  const targetPerDay = habit.targetPerDay || 1;
  const isCompletedToday = todayCount >= targetPerDay;

  // Derive streak stats on read rather than reading cached fields.
  const habitStats = useMemo(
    () => deriveHabitStats(habit, habit.completionHistory, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [habit.id, habit.completionHistory, today],
  );

  const getFrequencyLabel = () => {
    if (habit.frequencyType === 'daily') {
      return t('recurring.habit_card.daily_frequency', { count: targetPerDay });
    }
    if (Array.isArray(habit.daysOfWeek) && habit.daysOfWeek.length > 0) {
      const dayNames = [
        t('weekly.day_sun'),
        t('weekly.day_mon'),
        t('weekly.day_tue'),
        t('weekly.day_wed'),
        t('weekly.day_thu'),
        t('weekly.day_fri'),
        t('weekly.day_sat'),
      ];
      return habit.daysOfWeek
        .slice()
        .sort((a, b) => a - b)
        .map((d) => dayNames[d])
        .join(' · ');
    }
    return t('recurring.habit_card.weekly_frequency', { count: habit.targetDaysPerWeek || 7 });
  };

  return (
    <Card $completed={isCompletedToday} $compact={compact}>
      <CardHeader>
        <HabitInfo>
          <HabitTitle $compact={compact}>
            <HabitTitleButton onClick={() => onEdit(habit)} title={t('recurring.action_edit')}>
              {habit.emoji && <Emoji $compact={compact}>{habit.emoji}</Emoji>}
              {habit.name}
            </HabitTitleButton>
          </HabitTitle>
          {habit.description && (
            <HabitDescription $compact={compact}>{habit.description}</HabitDescription>
          )}
        </HabitInfo>
        <CheckInButton
          $checked={isCompletedToday}
          $compact={compact}
          onClick={() => !isArchived && onCheckIn(habit.id)}
          title={isCompletedToday ? t('recurring.habit_card.done_today') : t('recurring.habit_card.check_in')}
          disabled={isArchived}
        >
          {isCompletedToday ? '✓' : '+'}
        </CheckInButton>
      </CardHeader>

      {targetPerDay > 1 && (
        <TodayProgress $compact={compact}>
          <span>{t('recurring.habit_card.today_progress')}</span>
          <ProgressDots>
            {Array.from({ length: targetPerDay }).map((_, i) => (
              <ProgressDot key={i} $filled={i < todayCount} />
            ))}
          </ProgressDots>
          <span>{todayCount}/{targetPerDay}</span>
        </TodayProgress>
      )}

      <StatsRow $compact={compact}>
        <StatItem>
          <StatValue $compact={compact}>{habitStats.streak}</StatValue>
          <StatLabel $compact={compact}>{t('recurring.habit_card.current_streak')}</StatLabel>
        </StatItem>
        <StatItem>
          <StatValue $compact={compact}>{habitStats.longestStreak}</StatValue>
          <StatLabel $compact={compact}>{t('recurring.habit_card.longest_streak')}</StatLabel>
        </StatItem>
        <StatItem>
          <StatValue $compact={compact}>{habitStats.totalCompletions}</StatValue>
          <StatLabel $compact={compact}>{t('recurring.habit_card.total_completions')}</StatLabel>
        </StatItem>
      </StatsRow>

      <BadgeRow $compact={compact}>
        <FrequencyBadge $compact={compact}>{getFrequencyLabel()}</FrequencyBadge>
      </BadgeRow>

      <Actions $compact={compact}>
        {!isArchived && (
          <ActionButton $compact={compact} onClick={() => onEdit(habit)}>{t('recurring.action_edit')}</ActionButton>
        )}
        {isArchived ? (
          <ActionButton $compact={compact} onClick={() => onRestore?.(habit.id)}>{t('quest.card.unarchive')}</ActionButton>
        ) : (
          <ActionButton $compact={compact} onClick={() => onArchive(habit.id)}>{t('quest.action.archive')}</ActionButton>
        )}
        <ActionButton $compact={compact} $variant="danger" onClick={() => onDelete(habit.id)}>
          {t('daily.delete_btn')}
        </ActionButton>
      </Actions>
    </Card>
  );
}

export default HabitCard;
