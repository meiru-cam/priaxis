import { useMemo } from 'react';
import styled from 'styled-components';
import { useGameStore } from '../../../stores/game-store';
import { selectActiveSeasons, selectSeasonHistory, selectEvents } from '../../../stores/selectors';
import { parseDateKey } from '../../../lib/reflection-period';
import { ValueAllocationChart } from '../components/ValueAllocationChart';
import { type ValueTag } from '../../../types/reflection';
import { VALUE_COLORS_HEX } from '../value-colors';
import { useTranslation, type TranslationKey } from '../../../lib/i18n/useTranslation';
import {
  computeValueAlignment,
  computeXpBySkillInRange,
} from '../../../services/reflection-service';

interface Props {
  dateKey: string;
}

const StatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  margin-bottom: 16px;

  @media (max-width: 700px) {
    grid-template-columns: 1fr;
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
  grid-template-columns: 1.3fr 1fr;
  gap: 14px;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const SeasonCard = styled.div<{ $done: boolean; $color: string }>`
  padding: 12px 14px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-left: 3px solid ${({ $color }) => $color};
  border-radius: 10px;
  margin-bottom: 10px;
  opacity: ${({ $done }) => ($done ? 0.92 : 1)};

  & .name {
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    font-weight: ${({ theme }) => theme.typography.weights.semibold};
    line-height: 1.2;
    color: ${({ theme }) => theme.colors.text.primary};
  }

  & .meta {
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    font-weight: ${({ theme }) => theme.typography.weights.normal};
    line-height: 1.4;
    color: ${({ theme }) => theme.colors.text.tertiary};
    margin-top: 4px;
  }
`;

export function QuarterPane({ dateKey }: Props) {
  const { t } = useTranslation();
  const activeSeasons = useGameStore(selectActiveSeasons);
  const seasonHistory = useGameStore(selectSeasonHistory);
  const allSeasons = useMemo(() => [...activeSeasons, ...seasonHistory], [activeSeasons, seasonHistory]);
  const events = useGameStore(selectEvents);

  const range = useMemo(() => parseDateKey(dateKey).range, [dateKey]);
  const { start, end } = range;

  const startIso = start.toISOString();
  const endInclusiveIso = new Date(end.getTime() + 86_400_000 - 1).toISOString();
  const inQuarter = (iso?: string) => !!iso && iso >= startIso && iso <= endInclusiveIso;

  const seasonsThisQuarter = useMemo(() => {
    const pool = allSeasons;
    return pool.filter((s) => {
      if (s.status !== 'active') return false;
      const ended = s.endDate ?? s.completedAt;
      const started = s.startDate;
      return inQuarter(ended) || inQuarter(started);
    });
  }, [allSeasons, startIso, endInclusiveIso]);

  const valueAlignment = useMemo(
    () => computeValueAlignment(range, events),
    [range, events],
  );
  const { shareByValue, dominantValue, unassignedXp, xpByValue } = valueAlignment;
  const totalAssignedXp = Object.values(xpByValue).reduce((a, b) => a + b, 0);
  const totalXp = totalAssignedXp + (unassignedXp ?? 0);
  const unassignedShare = totalXp > 0 ? (unassignedXp ?? 0) / totalXp : 0;

  const topSkill = useMemo(
    () => computeXpBySkillInRange(events, range)[0],
    [events, range],
  );

  return (
    <>
      <StatsGrid>
        <Card>
          <h4>{t('reflection.quarter.seasons')}</h4>
          <div className="num">
            {seasonsThisQuarter.length}
            <small>{t('reflection.quarter.seasons_meta')}</small>
          </div>
        </Card>
        <Card>
          <h4>{t('reflection.quarter.value_alignment')}</h4>
          <div className="num">
            {totalAssignedXp > 0
              ? t(`reflection.value.${dominantValue}` as TranslationKey)
              : '—'}
            <small>{t('reflection.quarter.dominant')}</small>
          </div>
        </Card>
        <Card>
          <h4>{t('reflection.quarter.skill_leader')}</h4>
          <div className="num">
            {topSkill?.skill ?? '—'}
            <small>+{(topSkill?.xp ?? 0).toLocaleString()} XP</small>
          </div>
        </Card>
      </StatsGrid>
      <Body>
        <div>
          {seasonsThisQuarter.length === 0 && (
            <em>{t('reflection.quarter.no_seasons')}</em>
          )}
          {seasonsThisQuarter.map((s) => {
            const tag = ((s.values ?? [])[0] ?? 'career') as ValueTag;
            const color = VALUE_COLORS_HEX[tag] ?? VALUE_COLORS_HEX.career;
            const endedDate = s.endDate ?? s.completedAt;
            const isDone = !!endedDate;
            const startedDate = s.startDate;
            const progress = (s as { progress?: number }).progress ?? 0;
            return (
              <SeasonCard key={s.id} $done={isDone} $color={color}>
                <div className="name">{s.name ?? t('reflection.quarter.season_default')}</div>
                <div className="meta">
                  {isDone
                    ? t('reflection.quarter.closed_on', { date: endedDate?.slice(0, 10) ?? '—' })
                    : t('reflection.quarter.started_on', { date: startedDate?.slice(0, 10) ?? '—' })}{' '}
                  · {Math.round(progress * 100)}%
                </div>
              </SeasonCard>
            );
          })}
        </div>
        <ValueAllocationChart shareByValue={shareByValue} unassignedShare={unassignedShare} />
      </Body>
    </>
  );
}

export default QuarterPane;
