import { useMemo, useState } from 'react';
import styled from 'styled-components';
import { useGameStore } from '../../../stores';
import { selectHabits } from '../../../stores/selectors';
import { toDateKey } from '../../../stores/helpers/date-utils';
import type { Habit } from '../../../types/task';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { deriveHabitStats } from '../../../lib/habits/derive-habit-stats';

const HEAT_DAYS = 7;
const PANEL_LIMIT = 4;

const Panel = styled.div`
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 12px;
  padding: 16px 18px;
  margin-bottom: 18px;
`;

const PanelTitle = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
`;

const TitleText = styled.h3`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const HeadActions = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const Meta = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.accent.gold};
  font-weight: 500;
`;

const ManageButton = styled.button`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  padding: 4px 10px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  background: transparent;
  color: ${({ theme }) => theme.colors.text.secondary};
  border-radius: 6px;
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colors.bg.tertiary};
  }
`;

const HabitRow = styled.button<{ $done: boolean }>`
  display: flex;
  width: 100%;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border: none;
  background: transparent;
  cursor: pointer;
  text-align: left;
  border-top: 1px dashed ${({ theme }) => theme.colors.border.secondary};
  opacity: ${({ $done }) => ($done ? 0.65 : 1)};
  transition: opacity 0.2s ease, background 0.2s ease;

  &:first-of-type {
    border-top: none;
    padding-top: 4px;
  }

  &:hover {
    background: ${({ theme }) => theme.colors.bg.tertiary};
  }
`;

const Check = styled.span<{ $done: boolean }>`
  width: 18px;
  height: 18px;
  border-radius: 4px;
  border: 1.5px solid
    ${({ theme, $done }) => ($done ? theme.colors.accent.green || '#859900' : theme.colors.border.secondary)};
  background: ${({ theme, $done }) => ($done ? theme.colors.accent.green || '#859900' : 'transparent')};
  color: white;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
`;

const NameBlock = styled.div`
  flex: 1;
  min-width: 0;
`;

const Name = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Streak = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-top: 2px;
`;

const Heat = styled.div`
  display: flex;
  gap: 3px;
  flex-shrink: 0;
`;

const HeatCell = styled.span<{ $level: 0 | 1 | 2 | 3 | 4 }>`
  width: 10px;
  height: 10px;
  border-radius: 2px;
  background: ${({ $level }) => {
    switch ($level) {
      case 4:
        return '#859900';
      case 3:
        return 'rgba(133, 153, 0, 0.85)';
      case 2:
        return 'rgba(133, 153, 0, 0.55)';
      case 1:
        return 'rgba(133, 153, 0, 0.30)';
      default:
        return 'rgba(88, 110, 117, 0.18)';
    }
  }};
`;

const Footer = styled.button`
  width: 100%;
  margin-top: 8px;
  padding: 8px 0;
  border: none;
  background: transparent;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.accent.purple};
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
`;

const Empty = styled.div`
  text-align: center;
  padding: 16px 0;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

function levelFor(habit: Habit, dateKey: string, target: number): 0 | 1 | 2 | 3 | 4 {
  const entry = habit.completionHistory?.[dateKey];
  if (!entry) return 0;
  const count = entry.count || 0;
  if (count <= 0) return 0;
  if (target <= 0) return 4;
  const ratio = count / target;
  if (ratio >= 1) return 4;
  if (ratio >= 0.75) return 3;
  if (ratio >= 0.5) return 2;
  return 1;
}

interface HabitsPanelProps {
  onManage?: () => void;
}

export function HabitsPanel({ onManage }: HabitsPanelProps = {}) {
  const { t } = useTranslation();
  const habits = useGameStore(selectHabits);
  const checkInHabit = useGameStore((s) => s.checkInHabit);
  const backfillHabit = useGameStore((s) => s.backfillHabit);
  const [showAll, setShowAll] = useState(false);
  const todayKey = toDateKey(new Date());

  const todayDow = new Date().getDay(); // 0-6 (Sun=0)

  // A weekly habit with a specific daysOfWeek schedule only shows on its
  // scheduled days. Daily habits and weekly habits using the "any N days/week"
  // mode (no daysOfWeek) always show. The Manage Habits modal still lists all.
  const activeHabits = useMemo(
    () =>
      habits.filter((h) => {
        if (h.active === false) return false;
        if (h.frequencyType !== 'weekly') return true;
        if (!Array.isArray(h.daysOfWeek) || h.daysOfWeek.length === 0) return true;
        return h.daysOfWeek.includes(todayDow);
      }),
    [habits, todayDow]
  );

  const orderedHabits = useMemo(() => {
    const isDone = (h: Habit) =>
      (h.completionHistory?.[todayKey]?.count || 0) >= (h.targetPerDay || 1) ? 1 : 0;
    return [...activeHabits].sort((a, b) => isDone(a) - isDone(b));
  }, [activeHabits, todayKey]);

  const visible = showAll ? orderedHabits : orderedHabits.slice(0, PANEL_LIMIT);
  // Pre-compute stats for every visible habit once per render cycle, keyed on
  // each habit's completionHistory reference. Mirrors the useMemo pattern in
  // HabitCard.tsx so deriveHabitStats is not called on every row in the map()
  // below. orderedHabits (superset of visible) is used so the map is warm for
  // all rows regardless of showAll state.
  const habitStatsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof deriveHabitStats>>();
    for (const h of orderedHabits) {
      map.set(h.id, deriveHabitStats(h, h.completionHistory, todayKey));
    }
    return map;
  }, [orderedHabits, todayKey]);

  const bestStreak = useMemo(
    () => activeHabits.reduce(
      (m, h) => Math.max(m, habitStatsMap.get(h.id)?.streak ?? 0),
      0,
    ),
    [activeHabits, habitStatsMap],
  );

  const dateKeys = useMemo(() => {
    const keys: string[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = HEAT_DAYS - 1; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      keys.push(toDateKey(d));
    }
    return keys;
  }, []);

  return (
    <Panel>
      <PanelTitle>
        <TitleText>{t('daily.panel.habits_title')}</TitleText>
        <HeadActions>
          {bestStreak > 0 && <Meta>{bestStreak}-day streak</Meta>}
          {onManage && <ManageButton onClick={onManage}>Manage</ManageButton>}
        </HeadActions>
      </PanelTitle>
      {visible.length === 0 && (
        <Empty>No habits yet. Start one to build your streak.</Empty>
      )}
      {visible.map((habit) => {
        const target = habit.targetPerDay || 1;
        const todayCount = habit.completionHistory?.[todayKey]?.count || 0;
        const done = todayCount >= target;
        return (
          <HabitRow
            key={habit.id}
            $done={done}
            onClick={() => {
              if (done) {
                backfillHabit(habit.id, todayKey, false);
              } else {
                checkInHabit(habit.id);
              }
            }}
            title={done ? 'Click to undo today’s check-in' : 'Click to check in for today'}
          >
            <Check $done={done}>{done ? '✓' : ''}</Check>
            <NameBlock>
              <Name>
                {habit.emoji ? `${habit.emoji} ` : ''}
                {habit.name}
              </Name>
              <Streak>
                {habitStatsMap.get(habit.id)?.streak ?? 0}-day streak
                {habit.description ? ` · ${habit.description}` : ''}
              </Streak>
            </NameBlock>
            <Heat>
              {dateKeys.map((k) => (
                <HeatCell key={k} $level={levelFor(habit, k, target)} title={k} />
              ))}
            </Heat>
          </HabitRow>
        );
      })}
      {activeHabits.length > PANEL_LIMIT && (
        <Footer onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show less ↑' : `View all ${activeHabits.length} habits →`}
        </Footer>
      )}
    </Panel>
  );
}

export default HabitsPanel;
