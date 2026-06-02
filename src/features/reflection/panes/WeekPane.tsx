import { useMemo } from 'react';
import styled from 'styled-components';
import { useJournalStore } from '../../../stores/journal-store';
import { useGameStore } from '../../../stores/game-store';
import { selectTasks, selectArchivedTasks, selectQuests, selectActiveSeasons, selectSeasonHistory } from '../../../stores/selectors';
import { usePomodoroStore } from '../../../stores/pomodoro-store';
import { parseDateKey, dateKeyFor } from '../../../lib/reflection-period';
import { toDateKey } from '../../../stores/helpers/date-utils';
import type { CustomTask, MainQuest, Season } from '../../../types/task';
import type { QuestDelta, ValueTag } from '../../../types/reflection';
import { VALUE_TAGS } from '../../../types/reflection';
import { MOOD_RANK, isMood, type Mood } from '../../../types/mood';
import { DayTile } from '../components/DayTile';
import { QuestProgressSidebar } from '../components/QuestProgressSidebar';
import { useTranslation } from '../../../lib/i18n/useTranslation';

interface WeekPaneProps {
  dateKey: string; // 'YYYY-Www'
  onPrev: () => void;
  onNext: () => void;
  onDayTileClick: (dateKey: string) => void;
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const Wrap = styled.section`
  display: flex;
  flex-direction: column;
  gap: 16px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
`;

const TopRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 280px;
  gap: 16px;
  align-items: stretch;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const StatGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 12px;
  padding: 14px;
`;

const StatCell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px 6px;

  & .label {
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: ${({ theme }) => theme.colors.text.tertiary};
  }

  & .value {
    font-size: ${({ theme }) => theme.typography.sizes.xl};
    font-weight: 700;
    color: ${({ theme }) => theme.colors.text.primary};
    line-height: 1.1;
  }

  & .sub {
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    color: ${({ theme }) => theme.colors.text.tertiary};
  }
`;

const DayGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;

  @media (max-width: 900px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

const NavRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding-top: 4px;
`;

const NavBtn = styled.button`
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  color: ${({ theme }) => theme.colors.text.primary};
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  padding: 6px 14px;
  border-radius: 8px;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
    color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

const NavLabel = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
  min-width: 12ch;
  text-align: center;
`;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function questCategoryFromSeason(
  seasonId: string,
  seasons: Season[],
): ValueTag | 'craft' | undefined {
  const season = seasons.find((s) => s.id === seasonId);
  if (!season) return undefined;
  const first = (season.values ?? [])[0];
  if (first && (VALUE_TAGS as readonly string[]).includes(first)) return first as ValueTag;
  if (first === 'craft') return 'craft';
  return undefined;
}

/**
 * Compute QuestDelta[] for the visible week directly from store state. Mirrors
 * the heuristic in `reflection-service.ts:generateWeekReport` (see T5):
 *   delta ≈ (tasks completed this week / total quest tasks)
 *   endProgress = quest.progress / 100  (current snapshot)
 *   startProgress = max(0, endProgress - delta)
 * Quests with no completions this week are excluded. T15 will replace this
 * with the persisted PeriodReport from generateWeekReport().
 */
function computeWeekQuestDeltas(
  rangeStartMs: number,
  rangeEndMs: number,
  quests: MainQuest[],
  allTasks: CustomTask[],
): QuestDelta[] {
  const taskLinksToQuest = (t: CustomTask, questId: string): boolean =>
    t.linkedMainQuestId === questId || t.linkedQuestId === questId;

  const out: QuestDelta[] = [];
  for (const q of quests) {
    const tasksDoneThisPeriod = allTasks.filter((t) => {
      if (!taskLinksToQuest(t, q.id)) return false;
      if (!t.completedAt) return false;
      const ms = new Date(t.completedAt).getTime();
      return ms >= rangeStartMs && ms <= rangeEndMs;
    }).length;
    if (tasksDoneThisPeriod === 0) continue;

    const totalTasks = allTasks.filter((t) => taskLinksToQuest(t, q.id)).length;
    const deltaFraction = totalTasks > 0 ? tasksDoneThisPeriod / totalTasks : 0;
    const endProgress = (q.progress ?? 0) / 100;
    const startProgress = Math.max(0, endProgress - deltaFraction);
    out.push({
      id: q.id,
      title: q.title,
      // Category is resolved at the call site once seasons are loaded
      category: undefined,
      startProgress,
      endProgress,
      delta: endProgress - startProgress,
    });
  }
  out.sort((a, b) => b.delta - a.delta);
  return out;
}

function safeMood(m: string | undefined): Mood | null {
  return isMood(m) ? m : null;
}

function formatMoodAvg(avg: number | null): string {
  if (avg == null) return '—';
  return avg.toFixed(1);
}

// ─── Component ───────────────────────────────────────────────────────────────

export function WeekPane({ dateKey, onPrev, onNext, onDayTileClick }: WeekPaneProps) {
  const { t } = useTranslation();
  const dailyReviews = useJournalStore((s) => s.reviews.day);
  const customTasks = useGameStore(selectTasks);
  const archivedTasks = useGameStore(selectArchivedTasks);
  const mainQuests = useGameStore(selectQuests);
  const activeSeasons = useGameStore(selectActiveSeasons);
  const seasonHistory = useGameStore(selectSeasonHistory);
  const allSeasons = useMemo(() => [...activeSeasons, ...seasonHistory], [activeSeasons, seasonHistory]);
  const pomodoroToday = usePomodoroStore((s) => s.completedToday);
  const pomodoroHistory = usePomodoroStore((s) => s.dailyHistory);

  const { range } = parseDateKey(dateKey);

  // Local-timezone day so "today" rolls over at the user's midnight, not
  // UTC midnight (which mis-highlights the calendar near midnight in
  // non-UTC zones).
  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const days = useMemo(() => {
    const startMs = range.start.getTime();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(startMs + i * 86_400_000);
      const key = dateKeyFor('day', d);
      const dayLabel = DAY_LABELS[i];
      const dayNum = d.getUTCDate();
      const isWeekend = i === 5 || i === 6;
      return { key, dayLabel, dayNum, isWeekend, date: d };
    });
  }, [range.start]);

  const allTasks = useMemo(
    () => [...(customTasks ?? []), ...(archivedTasks ?? [])],
    [customTasks, archivedTasks],
  );

  const rangeStartMs = range.start.getTime();
  const rangeEndMs = range.end.getTime() + 86_400_000 - 1;

  // Per-day aggregates (tasks completed bucketed by completedAt day).
  const perDay = useMemo(() => {
    const map = new Map<string, { tasksDone: number }>();
    for (const d of days) {
      map.set(d.key, { tasksDone: 0 });
    }
    for (const t of allTasks) {
      if (!t.completedAt) continue;
      const slot = map.get(t.completedAt.slice(0, 10));
      if (!slot) continue;
      slot.tasksDone += 1;
    }
    return map;
  }, [days, allTasks]);

  const tasksDoneTotal = useMemo(() => {
    let count = 0;
    for (const slot of perDay.values()) count += slot.tasksDone;
    return count;
  }, [perDay]);

  // Reviews keyed by day
  const reviewByDay = useMemo(() => {
    const m = new Map<string, (typeof dailyReviews)[number]>();
    for (const r of dailyReviews) m.set(r.dateKey, r);
    return m;
  }, [dailyReviews]);

  const activeDays = days.filter((d) => {
    const slot = perDay.get(d.key);
    return (slot && slot.tasksDone > 0) || reviewByDay.has(d.key);
  }).length;

  const moodSamples = days
    .map((d) => safeMood(reviewByDay.get(d.key)?.mood))
    .filter((m): m is NonNullable<typeof m> => m !== null);
  const avgMood =
    moodSamples.length > 0
      ? moodSamples.reduce((acc, m) => acc + MOOD_RANK[m], 0) / moodSamples.length
      : null;

  // Quest deltas with category resolution (allSeasons already from store)
  const questDeltas: QuestDelta[] = useMemo(() => {
    const base = computeWeekQuestDeltas(rangeStartMs, rangeEndMs, mainQuests ?? [], allTasks);
    return base.map((d) => {
      const quest = (mainQuests ?? []).find((q) => q.id === d.id);
      const category =
        quest?.seasonId ? questCategoryFromSeason(quest.seasonId, allSeasons) : undefined;
      return { ...d, category };
    });
  }, [rangeStartMs, rangeEndMs, mainQuests, allTasks, allSeasons]);

  // Pomos: dailyHistory is the source of truth when populated (it also counts
  // free-form pomos with no linked task), but it was only added on 2026-05-13
  // and isn't back-filled, so for days that predate it — or got missed by a
  // stale-bundle race where complete() didn't run — fall back to summing
  // task.pomodoroCount bucketed by completedAt day. Take the max per day so a
  // present-but-lower dailyHistory never undershoots task-level evidence.
  const taskPomosByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of allTasks) {
      if (!t.completedAt || !t.pomodoroCount) continue;
      const dayKey = t.completedAt.slice(0, 10);
      map.set(dayKey, (map.get(dayKey) ?? 0) + t.pomodoroCount);
    }
    return map;
  }, [allTasks]);

  const getPomosForDay = (key: string, isToday: boolean): number => {
    const fromStore = isToday ? pomodoroToday : pomodoroHistory[key] ?? 0;
    const fromTasks = taskPomosByDay.get(key) ?? 0;
    return Math.max(fromStore, fromTasks);
  };

  const focusPomodoros = useMemo(() => {
    let sum = 0;
    for (const d of days) {
      sum += getPomosForDay(d.key, d.key === todayKey);
    }
    return sum;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, todayKey, pomodoroToday, pomodoroHistory, taskPomosByDay]);

  return (
    <Wrap>
      <TopRow>
        <StatGrid>
          <StatCell>
            <span className="label">{t('reflection.week.tasks_done')}</span>
            <span className="value">{tasksDoneTotal}</span>
          </StatCell>
          <StatCell>
            <span className="label">{t('reflection.week.active_days')}</span>
            <span className="value">{activeDays}</span>
            <span className="sub">{t('reflection.week.of_n', { n: 7 })}</span>
          </StatCell>
          <StatCell>
            <span className="label">{t('reflection.week.focus')}</span>
            <span className="value">{focusPomodoros}</span>
            <span className="sub">{t('reflection.week.pomodoros')}</span>
          </StatCell>
          <StatCell>
            <span className="label">{t('reflection.week.quests_advanced')}</span>
            <span className="value">{questDeltas.length}</span>
          </StatCell>
          <StatCell>
            <span className="label">{t('reflection.week.avg_mood')}</span>
            <span className="value">{formatMoodAvg(avgMood)}</span>
            <span className="sub">{t('reflection.week.mood_entries', { n: moodSamples.length })}</span>
          </StatCell>
          <StatCell>
            <span className="label">{t('reflection.week.reviews')}</span>
            <span className="value">{moodSamples.length}</span>
            <span className="sub">{t('reflection.week.of_n', { n: 7 })}</span>
          </StatCell>
        </StatGrid>

        <QuestProgressSidebar deltas={questDeltas} />
      </TopRow>

      <DayGrid>
        {days.map((d) => {
          const slot = perDay.get(d.key) ?? { tasksDone: 0 };
          const isThisDayToday = d.key === todayKey;
          // Per-day badge mirrors the weekly total: prefer dailyHistory /
          // live counter, fall back to task.pomodoroCount summed by
          // completedAt day so pre-2026-05-13 pomos still show.
          const pomodoros = getPomosForDay(d.key, isThisDayToday);
          return (
            <DayTile
              key={d.key}
              dateKey={d.key}
              dayLabel={d.dayLabel}
              dayNum={d.dayNum}
              isToday={isThisDayToday}
              isWeekend={d.isWeekend}
              tasksDoneCount={slot.tasksDone}
              pomodoros={pomodoros}
              review={reviewByDay.get(d.key)}
              onClick={() => onDayTileClick(d.key)}
            />
          );
        })}
      </DayGrid>

      <NavRow>
        <NavBtn type="button" onClick={onPrev} aria-label={t('reflection.week.prev_aria')}>
          {t('reflection.week.prev')}
        </NavBtn>
        <NavLabel>{dateKey}</NavLabel>
        <NavBtn type="button" onClick={onNext} aria-label={t('reflection.week.next_aria')}>
          {t('reflection.week.next')}
        </NavBtn>
      </NavRow>
    </Wrap>
  );
}

export default WeekPane;
