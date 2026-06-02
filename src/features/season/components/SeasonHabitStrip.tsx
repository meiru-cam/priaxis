/**
 * SeasonHabitStrip Component
 * Bottom strip below chapters in a season card. Shows habits (120-day
 * challenge) grouped by chapter. Recurring-task section was removed in v22.
 */

import { useState } from 'react';
import styled, { useTheme } from 'styled-components';
import type { Season, Habit } from '../../../types/task';
import { getChallengeProgress } from '../../../stores/slices/habit-slice';
import { getCategoryColor } from '../../../lib/category-colors';
import { HabitChipExpanded } from './HabitChipExpanded';

interface SeasonHabitStripProps {
  season: Season;
  habits: Habit[];
  chapters: { id: string; title: string }[];
}

// ─── Styled Components ───────────────────────────────────────────────────────

const Strip = styled.div`
  padding: 16px 20px;
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const SectionHeader = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-bottom: 8px;
`;

const GroupLabel = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-bottom: 4px;
  margin-top: 6px;
`;

const ChipRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const HabitChip = styled.button<{ $color: string; $equipped: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 20px;
  border: 1px solid ${({ $color, $equipped }) => ($equipped ? '#10b981' : $color + '60')};
  background: ${({ $color, $equipped }) => ($equipped ? '#10b98115' : $color + '18')};
  color: ${({ theme }) => theme.colors.text.primary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ $color, $equipped }) => ($equipped ? '#10b981' : $color)};
    background: ${({ $color, $equipped }) => ($equipped ? '#10b98125' : $color + '30')};
  }
`;

const ChipFraction = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  opacity: 0.7;
`;

const ExpandedContainer = styled.div`
  margin-top: 2px;
  margin-bottom: 4px;
`;

// ─── Helpers ─────────────────────────────────────────────────────────────────

const SEASON_KEY = '_season';

function groupByChapter<T extends { chapterId?: string }>(
  items: T[],
  chapters: { id: string; title: string }[]
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  const chapterIds = new Set(chapters.map((c) => c.id));

  for (const item of items) {
    const key = item.chapterId && chapterIds.has(item.chapterId) ? item.chapterId : SEASON_KEY;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(item);
  }
  return map;
}

// ─── Component ───────────────────────────────────────────────────────────────

export function SeasonHabitStrip({
  season,
  habits,
  chapters,
}: SeasonHabitStripProps) {
  const theme = useTheme();
  const [expandedHabitId, setExpandedHabitId] = useState<string | null>(null);

  const seasonHabits = habits.filter((h) => h.seasonId === season.id && h.active);

  if (seasonHabits.length === 0) return null;

  const habitGroups = groupByChapter(seasonHabits, chapters);

  const orderedKeys = [
    ...(habitGroups.has(SEASON_KEY) ? [SEASON_KEY] : []),
    ...chapters.map((c) => c.id).filter((id) => habitGroups.has(id)),
  ];

  const habitColor = getCategoryColor(theme, season.category);

  const handleHabitClick = (id: string) => {
    setExpandedHabitId((prev) => (prev === id ? null : id));
  };

  const chapterTitleMap = new Map(chapters.map((c) => [c.id, c.title]));

  return (
    <Strip>
      <div>
        <SectionHeader>Habits · 120-DAY CHALLENGE</SectionHeader>
        {orderedKeys.map((key) => {
          const group = habitGroups.get(key);
          if (!group || group.length === 0) return null;
          return (
            <div key={key}>
              {key !== SEASON_KEY && (
                <GroupLabel>{chapterTitleMap.get(key)}</GroupLabel>
              )}
              <ChipRow>
                {group.map((habit) => {
                  const { current } = getChallengeProgress(habit);
                  const target = habit.challengeTarget || 100;
                  return (
                    <div key={habit.id}>
                      <HabitChip
                        $color={habitColor}
                        $equipped={!!habit.equipped}
                        onClick={() => handleHabitClick(habit.id)}
                      >
                        {habit.emoji && <span>{habit.emoji}</span>}
                        {habit.name}
                        <ChipFraction>{current}/{target}</ChipFraction>
                      </HabitChip>
                      {expandedHabitId === habit.id && (
                        <ExpandedContainer>
                          <HabitChipExpanded habit={habit} categoryColor={habitColor} />
                        </ExpandedContainer>
                      )}
                    </div>
                  );
                })}
              </ChipRow>
            </div>
          );
        })}
      </div>
    </Strip>
  );
}

export default SeasonHabitStrip;
