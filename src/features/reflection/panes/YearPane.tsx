import { useMemo } from 'react';
import styled from 'styled-components';
import { useGameStore } from '../../../stores/game-store';
import { selectEvents } from '../../../stores/selectors';
import { type ValueTag } from '../../../types/reflection';
import { ValueArcHeatmap } from '../components/ValueArcHeatmap';
import { useTranslation, type TranslationKey } from '../../../lib/i18n/useTranslation';
import { computeValueArc } from '../../../services/reflection-service';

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

const Panel = styled.div`
  padding: 16px 18px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 12px;

  & h3 {
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    font-weight: ${({ theme }) => theme.typography.weights.semibold};
    line-height: 1.2;
    color: ${({ theme }) => theme.colors.text.primary};
  }
`;

const UnassignedCaption = styled.div`
  margin-top: 10px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.medium};
  line-height: 1.2;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

export function YearPane({ dateKey }: Props) {
  const { t } = useTranslation();
  const events = useGameStore(selectEvents);
  const year = Number(dateKey);
  const currentMonth =
    new Date().getUTCFullYear() === year ? new Date().getUTCMonth() : 11;

  const arcData = useMemo(() => computeValueArc(year, events), [events, year]);

  const totals = arcData.rows.map((r) => ({
    value: r.value,
    sum: r.monthlyXp.reduce((a, b) => a + b, 0),
  }));
  const totalAssignedXp = totals.reduce((a, b) => a + b.sum, 0);
  const unassignedXp = arcData.unassignedXp ?? 0;
  const totalXp = totalAssignedXp + unassignedXp;
  const throughLine: ValueTag =
    [...totals].sort((a, b) => b.sum - a.sum)[0]?.value ?? 'career';

  return (
    <>
      <StatsGrid>
        <Card>
          <h4>{t('reflection.year.through_line')}</h4>
          <div className="num">
            {t(`reflection.value.${throughLine}` as TranslationKey)} {t('reflection.year.arc_suffix')}
            <small>{t('reflection.year.dominant_value')}</small>
          </div>
        </Card>
        <Card>
          <h4>{t('reflection.year.year_xp')}</h4>
          <div className="num">
            +{totalXp.toLocaleString()}
            <small>{t('reflection.year.year_to_date', { year })}</small>
          </div>
        </Card>
        <Card>
          <h4>{t('reflection.year.pattern')}</h4>
          <div className="num">
            <small>{t('reflection.year.see_report')}</small>
          </div>
        </Card>
      </StatsGrid>
      <Panel>
        <h3 style={{ margin: 0, marginBottom: 10 }}>{t('reflection.year.value_arc', { year })}</h3>
        <ValueArcHeatmap data={arcData} currentMonthIndex={currentMonth} />
        {unassignedXp > 0 && (
          <UnassignedCaption>
            {t('reflection.value.unassigned')}: +{unassignedXp.toLocaleString()} XP
          </UnassignedCaption>
        )}
      </Panel>
    </>
  );
}

export default YearPane;
