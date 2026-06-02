import { useMemo } from 'react';
import styled from 'styled-components';
import { useGameStore } from '../../../stores/game-store';
import { selectTasks, selectArchivedTasks, selectQuests, selectActiveSeasons, selectSeasonHistory, selectEvents } from '../../../stores/selectors';
import { useJournalStore } from '../../../stores/journal-store';
import { parseDateKey } from '../../../lib/reflection-period';
import { toDateKey } from '../../../stores/helpers/date-utils';
import { SeasonProgressStrip } from '../components/SeasonProgressStrip';
import { computeXpInRange, computeMonthQuestProgressDelta } from '../../../services/reflection-service';
import { useTranslation } from '../../../lib/i18n/useTranslation';

interface Props {
  dateKey: string;
}

const StatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin-bottom: 16px;

  @media (max-width: 700px) {
    grid-template-columns: repeat(2, 1fr);
  }
`;

const Card = styled.div`
  padding: 12px 14px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 10px;

  & h4 {
    margin: 0 0 4px;
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    font-weight: ${({ theme }) => theme.typography.weights.semibold};
    line-height: 1.2;
    color: ${({ theme }) => theme.colors.text.primary};
  }

  & .num {
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes['2xl']};
    font-weight: ${({ theme }) => theme.typography.weights.bold};
    line-height: 1;
    color: ${({ theme }) => theme.colors.text.primary};
    margin: 4px 0;
  }

  & .num small {
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    color: ${({ theme }) => theme.colors.text.tertiary};
    margin-left: 4px;
    font-weight: 500;
  }
`;

const Body = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const Panel = styled.div`
  padding: 16px 18px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 12px;

  & h3 {
    margin: 0 0 10px;
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    font-weight: ${({ theme }) => theme.typography.weights.semibold};
    line-height: 1;
    color: ${({ theme }) => theme.colors.text.primary};
  }
`;

const SeasonStripList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const QuestList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;

  & li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
    border-top: 1px dashed ${({ theme }) => theme.colors.border.secondary};
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    font-weight: ${({ theme }) => theme.typography.weights.normal};
    line-height: 1.4;
  }

  & li:first-child {
    border-top: none;
    padding-top: 0;
  }

  & .status {
    width: 14px;
    text-align: center;
  }

  & .name {
    flex: 1;
    color: ${({ theme }) => theme.colors.text.primary};
  }
`;

export function MonthPane({ dateKey }: Props) {
  const { t } = useTranslation();
  const quests = useGameStore(selectQuests);
  const seasons = useGameStore(selectActiveSeasons);
  const seasonHistory = useGameStore(selectSeasonHistory);
  const customTasks = useGameStore(selectTasks);
  const archivedTasks = useGameStore(selectArchivedTasks);
  const events = useGameStore(selectEvents);
  const dailyReviews = useJournalStore((s) => s.reviews.day);

  const range = useMemo(() => parseDateKey(dateKey).range, [dateKey]);
  const { start, end } = range;

  const monthStats = useMemo(() => {
    // Local-day boundaries so the month range matches the calendar dates
    // the user sees in their timezone.
    const startKey = toDateKey(start);
    const endKey = toDateKey(end);
    const inMonth = (iso?: string) => !!iso && iso >= startKey && iso <= endKey;
    const completed = (quests ?? []).filter(
      (q) => inMonth(q.completedAt?.slice(0, 10)),
    );
    const active = (quests ?? []).filter(
      (q) => q.status !== 'completed' && !inMonth(q.completedAt),
    );
    const activeDays = dailyReviews.filter(
      (r) => r.dateKey >= startKey && r.dateKey <= endKey,
    ).length;

    const contributingSeasonIds = new Set<string>((seasons ?? []).map((s) => s.id));
    for (const s of seasonHistory ?? []) {
      const touched = (quests ?? []).some(
        (q) => q.seasonId === s.id && inMonth(q.completedAt?.slice(0, 10)),
      );
      if (touched) contributingSeasonIds.add(s.id);
    }
    const contributingSeasonQuests = (quests ?? []).filter(
      (q) => q.seasonId && contributingSeasonIds.has(q.seasonId),
    );
    const allTasks = [...(customTasks ?? []), ...(archivedTasks ?? [])];
    const seasonProgressAddedPct = computeMonthQuestProgressDelta(
      contributingSeasonQuests,
      allTasks,
      range,
    );

    const skillsXp = computeXpInRange(events, range);

    return {
      questsCompleted: completed.length,
      questsActive: active.length,
      activeDays,
      skillsXp,
      seasonProgressAddedPct,
    };
  }, [quests, seasons, seasonHistory, customTasks, archivedTasks, events, dailyReviews, start, end, range]);

  return (
    <>
      <StatsGrid>
        <Card>
          <h4>{t('reflection.month.quests')}</h4>
          <div className="num">
            {monthStats.questsCompleted}
            <small>{t('reflection.month.quests_landed')}</small>
          </div>
        </Card>
        <Card>
          <h4>{t('reflection.month.active_days')}</h4>
          <div className="num">
            {monthStats.activeDays}
            <small>
              {t('reflection.month.of_n', { n: Math.round((end.getTime() - start.getTime()) / 86400000 + 1) })}
            </small>
          </div>
        </Card>
        <Card>
          <h4>{t('reflection.month.skills')}</h4>
          <div className="num">
            +{monthStats.skillsXp.toLocaleString()}
            <small>{t('reflection.month.xp_this_month')}</small>
          </div>
        </Card>
        <Card>
          <h4>{t('reflection.month.season')}</h4>
          <div className="num">
            {Math.round(monthStats.seasonProgressAddedPct * 100)}%
          </div>
        </Card>
      </StatsGrid>
      <Body>
        <Panel>
          <h3>{t('reflection.month.quests_this_month')}</h3>
          <QuestList>
            {(quests ?? [])
              .slice(0, 7)
              .map((q: { id: string; title: string; status?: string }) => (
                <li key={q.id}>
                  <span className="status">{q.status === 'completed' ? '✓' : '▸'}</span>
                  <span className="name">{q.title}</span>
                </li>
              ))}
          </QuestList>
        </Panel>
        <Panel>
          <h3>{t('reflection.month.season_progress')}</h3>
          {(seasons ?? []).length === 0 ? (
            <em>{t('reflection.month.no_active_season')}</em>
          ) : (
            <SeasonStripList>
              {(seasons ?? []).map((s) => {
                const now = Date.now();
                const startMs = s.startDate ? new Date(s.startDate).getTime() : now;
                const endMs = s.endDate
                  ? new Date(s.endDate).getTime()
                  : startMs + 90 * 86400000;
                const daysElapsedPct =
                  endMs > startMs
                    ? Math.max(0, Math.min(1, (now - startMs) / (endMs - startMs)))
                    : 0;
                const linked = (quests ?? []).filter((q) => q.seasonId === s.id);
                const questCompletionPct = linked.length > 0
                  ? linked.reduce((sum, q) => sum + (q.progress ?? 0), 0)
                      / linked.length / 100
                  : 0;
                return (
                  <SeasonProgressStrip
                    key={s.id}
                    seasonName={s.name ?? t('reflection.month.active_season_default')}
                    questCompletionPct={questCompletionPct}
                    daysElapsedPct={daysElapsedPct}
                  />
                );
              })}
            </SeasonStripList>
          )}
        </Panel>
      </Body>
    </>
  );
}

export default MonthPane;
