import { useMemo } from 'react';
import styled from 'styled-components';
import { useGameStore } from '../../../stores';
import { selectTasks, selectArchivedTasks, selectQuests, selectActiveSeasons } from '../../../stores/selectors';
import { usePomodoroStore } from '../../../stores/pomodoro-store';
import { toDateKey } from '../../../stores/helpers/date-utils';
import {
  getEffectiveQuestStatus,
  getEffectiveSeasonStatus,
} from '../../../lib/hierarchy-status';
import { getPausedQuestIds, isDailyEligibleTask } from '../daily-task-filters';
import type { CustomTask } from '../../../types/task';

const EMPTY_TASKS: CustomTask[] = [];

const Row = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin-bottom: 24px;

  @media (max-width: 720px) {
    grid-template-columns: repeat(2, 1fr);
  }
`;

const Tile = styled.div<{ $hue?: 'purple' | 'green' | 'gold' | 'blue' }>`
  background: ${({ theme, $hue }) => {
    switch ($hue) {
      case 'purple':
        return 'rgba(108, 113, 196, 0.10)';
      case 'green':
        return 'rgba(133, 153, 0, 0.10)';
      case 'gold':
        return 'rgba(181, 137, 0, 0.10)';
      case 'blue':
        return 'rgba(38, 139, 210, 0.10)';
      default:
        return theme.colors.bg.card;
    }
  }};
  border: 1px solid
    ${({ theme, $hue }) => {
      switch ($hue) {
        case 'purple':
          return 'rgba(108, 113, 196, 0.35)';
        case 'green':
          return 'rgba(133, 153, 0, 0.35)';
        case 'gold':
          return 'rgba(181, 137, 0, 0.35)';
        case 'blue':
          return 'rgba(38, 139, 210, 0.35)';
        default:
          return theme.colors.border.primary;
      }
    }};
  border-radius: 10px;
  padding: 12px 14px;
`;

const Label = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const Value = styled.div<{ $hue?: 'purple' | 'green' | 'gold' | 'blue' }>`
  font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  font-weight: 700;
  margin-top: 4px;
  color: ${({ theme, $hue }) => {
    switch ($hue) {
      case 'purple':
        return theme.colors.accent.purple;
      case 'green':
        return theme.colors.accent.green || theme.colors.accent.primary;
      case 'gold':
        return theme.colors.accent.gold;
      case 'blue':
        return theme.colors.accent.blue || theme.colors.accent.primary;
      default:
        return theme.colors.text.primary;
    }
  }};
`;

const Delta = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-top: 4px;
`;

export function DailyStatsRow() {
  const seasons = useGameStore(selectActiveSeasons);
  const mainQuests = useGameStore(selectQuests);
  const customTasks = useGameStore(selectTasks) ?? EMPTY_TASKS;
  const archivedTasks = useGameStore(selectArchivedTasks) ?? EMPTY_TASKS;
  const pomosToday = usePomodoroStore((s) => s.completedToday);

  const stats = useMemo(() => {
    const activeSeasons = seasons.filter((s) => getEffectiveSeasonStatus(s) === 'active');
    const activeQuests = mainQuests.filter(
      (q) => getEffectiveQuestStatus(q, seasons) === 'active'
    );
    const pausedQuestIds = getPausedQuestIds(mainQuests, seasons);

    const todayKey = toDateKey(new Date());
    const allTasks = [...customTasks, ...archivedTasks].filter((task) =>
      isDailyEligibleTask(task, pausedQuestIds)
    );
    // Tasks "owed" today: deadline today, overdue (deadline before today AND
    // not completed), or completed today regardless of deadline.
    const todayTasks = allTasks.filter((t) => {
      const isCompleted = t.status === 'completed' || t.completed;
      if (t.completedAt && t.completedAt.startsWith(todayKey)) return true;
      if (t.deadline === todayKey) return true;
      if (t.deadline && t.deadline < todayKey && !isCompleted) return true;
      return false;
    });
    const todayDone = todayTasks.filter(
      (t) => t.status === 'completed' || t.completed
    ).length;
    const todayOverdue = todayTasks.filter((t) => {
      const isCompleted = t.status === 'completed' || t.completed;
      return !isCompleted && t.deadline && t.deadline < todayKey;
    }).length;

    // Average season progress derived from linked quest progress.
    const avgSeason = activeSeasons.length > 0
      ? (() => {
          const perSeason = activeSeasons.map((season) => {
            const seasonQuests = mainQuests.filter((q) => q.seasonId === season.id);
            if (seasonQuests.length === 0) return 0;
            return seasonQuests.reduce((sum, q) => sum + (q.progress || 0), 0) / seasonQuests.length;
          });
          return Math.round(perSeason.reduce((sum, p) => sum + p, 0) / perSeason.length);
        })()
      : 0;

    const dueThisWeek = activeQuests.filter((q) => {
      if (!q.deadline) return false;
      const [year, month, day] = q.deadline.split('-').map(Number);
      if (!year || !month || !day) return false;
      const deadline = new Date(year, month - 1, day);
      const now = new Date();
      const ms = deadline.getTime() - now.getTime();
      const days = ms / (24 * 60 * 60 * 1000);
      return days >= 0 && days <= 7;
    }).length;

    return {
      activeCount: activeQuests.length,
      dueThisWeek,
      todayDone,
      todayTotal: todayTasks.length,
      todayOverdue,
      pomosToday,
      avgSeason,
      activeSeasonCount: activeSeasons.length,
    };
  }, [seasons, mainQuests, customTasks, archivedTasks, pomosToday]);

  return (
    <Row>
      <Tile $hue="purple">
        <Label>Active Quests</Label>
        <Value $hue="purple">{stats.activeCount}</Value>
        <Delta>
          {stats.dueThisWeek > 0 ? `${stats.dueThisWeek} due this week` : 'no week-end deadlines'}
        </Delta>
      </Tile>
      <Tile $hue="green">
        <Label>Tasks Done · Today</Label>
        <Value $hue="green">
          {stats.todayDone} / {stats.todayTotal}
        </Value>
        <Delta>
          {stats.todayTotal === 0
            ? 'no tasks scheduled'
            : stats.todayDone === stats.todayTotal
              ? 'all caught up'
              : stats.todayOverdue > 0
                ? `${stats.todayTotal - stats.todayDone} remaining · ${stats.todayOverdue} overdue`
                : `${stats.todayTotal - stats.todayDone} remaining`}
        </Delta>
      </Tile>
      <Tile $hue="gold">
        <Label>🍅 Pomos</Label>
        <Value $hue="gold">{stats.pomosToday}</Value>
        <Delta>{stats.pomosToday * 25} min focused</Delta>
      </Tile>
      <Tile $hue="blue">
        <Label>Avg Season Progress</Label>
        <Value $hue="blue">{stats.avgSeason}%</Value>
        <Delta>
          {stats.activeSeasonCount} active season
          {stats.activeSeasonCount === 1 ? '' : 's'}
        </Delta>
      </Tile>
    </Row>
  );
}

export default DailyStatsRow;
