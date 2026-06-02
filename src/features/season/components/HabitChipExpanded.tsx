/**
 * HabitChipExpanded Component
 * Expanded inline panel for habit check-in, shown when a habit chip is clicked.
 */

import { useMemo } from 'react';
import styled from 'styled-components';
import type { Habit } from '../../../types/task';
import { getChallengeProgress } from '../../../stores/slices/habit-slice';
import { useGameStore } from '../../../stores/game-store';
import { deriveHabitStats } from '../../../lib/habits/derive-habit-stats';

interface HabitChipExpandedProps {
  habit: Habit;
  categoryColor: string;
}

const Panel = styled.div<{ $color: string }>`
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ $color }) => $color}40;
  border-radius: 10px;
  padding: 14px 16px;
  margin-top: 6px;
`;

const HabitTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
`;

const Emoji = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xl};
`;

const HabitName = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.base};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const MetaLine = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.secondary};
  margin-bottom: 10px;
`;

const CheckInButton = styled.button<{ $color: string }>`
  padding: 5px 14px;
  background: #10b981;
  border: none;
  border-radius: 6px;
  color: white;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 600;
  cursor: pointer;
  margin-bottom: 10px;
  transition: opacity 0.2s;

  &:hover {
    opacity: 0.85;
  }
`;

const ProgressBarTrack = styled.div`
  height: 6px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 3px;
  overflow: hidden;
  margin-bottom: 6px;
`;

const ProgressBarFill = styled.div<{ $width: number; $color: string }>`
  height: 100%;
  width: ${({ $width }) => $width}%;
  background: ${({ $color }) => $color};
  border-radius: 3px;
  transition: width 0.3s ease;
`;

const ProgressRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
`;

const ProgressLeft = styled.span`
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const ProgressRight = styled.span<{ $warn: boolean }>`
  color: ${({ $warn, theme }) => ($warn ? '#ef4444' : theme.colors.text.tertiary)};
`;

const EquippedBadge = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: #10b981;
  font-weight: 600;
  margin-top: 4px;
`;

export function HabitChipExpanded({ habit, categoryColor }: HabitChipExpandedProps) {
  const checkInHabit = useGameStore((s) => s.checkInHabit);
  const { current, daysElapsed, remaining } = getChallengeProgress(habit);

  // Derive streak on read rather than reading cached field.
  const habitStats = useMemo(
    () => deriveHabitStats(habit, habit.completionHistory),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [habit.id, habit.completionHistory],
  );

  const target = habit.challengeTarget || 100;
  const window = habit.challengeWindow || 120;
  const daysLeft = Math.max(0, window - daysElapsed);
  const pct = Math.min(100, Math.round((current / target) * 100));

  // Pace warning: need more than (remaining / daysLeft) per day
  const requiredRate = daysLeft > 0 ? remaining / daysLeft : remaining;
  const currentRate = daysElapsed > 0 ? current / daysElapsed : 0;
  const isWarn = !habit.equipped && daysLeft > 0 && requiredRate > currentRate;
  const neededRateStr = requiredRate.toFixed(1);
  const currentRateStr = Math.round(currentRate * 100);

  return (
    <Panel $color={categoryColor}>
      <HabitTitle>
        {habit.emoji && <Emoji>{habit.emoji}</Emoji>}
        <HabitName>{habit.name}</HabitName>
      </HabitTitle>

      <MetaLine>
        Day {daysElapsed} of {window} · Streak: {habitStats.streak} days
      </MetaLine>

      {!habit.equipped && (
        <CheckInButton $color={categoryColor} onClick={() => checkInHabit(habit.id)}>
          Check in
        </CheckInButton>
      )}

      <ProgressBarTrack>
        <ProgressBarFill $width={pct} $color={habit.equipped ? '#10b981' : categoryColor} />
      </ProgressBarTrack>

      <ProgressRow>
        <ProgressLeft>{current}/{target} completed</ProgressLeft>
        {habit.equipped ? (
          <EquippedBadge>✓ Equipped!</EquippedBadge>
        ) : isWarn ? (
          <ProgressRight $warn>
            ⚠ Need {neededRateStr} in {daysLeft} days ({currentRateStr}% rate)
          </ProgressRight>
        ) : (
          <ProgressRight $warn={false}>
            {remaining} more to equip
          </ProgressRight>
        )}
      </ProgressRow>
    </Panel>
  );
}

export default HabitChipExpanded;
