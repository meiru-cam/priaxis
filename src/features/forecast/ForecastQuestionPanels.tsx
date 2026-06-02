/**
 * Open + Resolved panels — tab-based card grid below the map.
 *
 * Open  : 2-up card grid sorted by swing DESC, top 3 movers get a "one move" hint.
 * Resolved : past forecasts with YES/NO + per-question Brier contribution.
 *
 * Grouping wraps both tabs in GroupAccordion sections; groups are sorted by
 * max swing DESC so the most-actionable group expands first.
 */

import { useMemo, useState } from 'react';
import styled from 'styled-components';
import type { Forecast } from '../../types/forecast';
import type { ValueTag } from '../../types/reflection';
import { useTranslation } from '../../lib/i18n/useTranslation';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useGameStore, useKGStore } from '../../stores';
import { selectQuests, selectActiveSeasons } from '../../stores/selectors';
import { VALUE_COLORS_HEX } from '../reflection/value-colors';
import { categoryForForecast } from './forecast-category';
import type { Grouping, ForecastGroup } from './forecast-grouping';
import { groupForecastsByGoal, groupForecastsByType } from './forecast-grouping';

interface Props {
  forecasts: Forecast[];
  onSelect: (f: Forecast) => void;
  grouping: Grouping;
  tab: 'open' | 'resolved';
}

// ─── Shared layout ────────────────────────────────────────────────────────────

const CardGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  align-items: start;

  @media (max-width: 680px) {
    grid-template-columns: 1fr;
  }
`;

const Empty = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  padding: 20px 0;
  text-align: center;
`;

// ─── Forecast card (open tab) ─────────────────────────────────────────────────

const Card = styled.button`
  display: block;
  width: 100%;
  text-align: left;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  padding: 12px 14px;
  cursor: pointer;
  color: inherit;
  transition: transform 0.12s ease, box-shadow 0.12s ease;

  &:hover,
  &:focus-visible {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px ${({ theme }) => theme.colors.bg.primary}40;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 2px;
  }
`;

const CardTopRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 8px;
`;

const CardQuestion = styled.span`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
  color: ${({ theme }) => theme.colors.text.primary};
  line-height: 1.35;
  flex: 1;
`;

const CardEstimate = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  flex-shrink: 0;
`;

const CardEstLabel = styled.span`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  line-height: 1.2;
`;

const CardEstValue = styled.span`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.base};
  font-weight: 700;
  color: ${({ theme }) => theme.colors.text.primary};
  line-height: 1.2;
`;

const CardMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.secondary};
  margin-bottom: 8px;
  flex-wrap: wrap;
`;

const CategoryDot = styled.span<{ $color: string }>`
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  flex-shrink: 0;
`;

const SwingChip = styled.span<{ $high: boolean }>`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  padding: 1px 6px;
  border-radius: 999px;
  background: ${({ theme, $high }) =>
    $high ? `${theme.colors.accent.gold}26` : `${theme.colors.accent.purple}1a`};
  color: ${({ theme, $high }) => ($high ? theme.colors.accent.gold : theme.colors.accent.purple)};
  border: 1px solid
    ${({ theme, $high }) =>
      $high ? `${theme.colors.accent.gold}4d` : `${theme.colors.accent.purple}33`};
`;

// Estimate bar: full-width gradient track with a knob at the current probability.
const BarWrap = styled.div`
  position: relative;
  height: 4px;
  border-radius: 2px;
  margin-bottom: 8px;
  background: linear-gradient(
    to right,
    ${({ theme }) => theme.colors.semantic.danger} 0%,
    ${({ theme }) => theme.colors.semantic.warning} 50%,
    ${({ theme }) => theme.colors.semantic.success} 100%
  );
`;

const BarKnob = styled.div<{ $left: number }>`
  position: absolute;
  top: 50%;
  left: ${({ $left }) => $left}%;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 2px solid ${({ theme }) => theme.colors.accent.purple};
  transform: translate(-50%, -50%);
  box-shadow: ${({ theme }) => theme.shadows.sm};
`;

const OneMoveHint = styled.div`
  border-left: 3px solid ${({ theme }) => theme.colors.accent.purple};
  padding: 6px 8px;
  background: ${({ theme }) => theme.colors.bg.secondary};
  margin-top: 8px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.primary};
  line-height: 1.4;
`;

const OneMoveSubline = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

// ─── Resolved rows ────────────────────────────────────────────────────────────

const ResolvedRow = styled.button`
  display: block;
  width: 100%;
  text-align: left;
  background: transparent;
  border: none;
  padding: 8px 0;
  border-top: 1px dashed ${({ theme }) => theme.colors.border.secondary};
  cursor: pointer;
  color: inherit;

  &:first-child {
    border-top: none;
    padding-top: 4px;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 2px;
    border-radius: 4px;
  }

  h4 {
    margin: 0 0 3px;
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-weight: 500;
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    line-height: 1.35;
    color: ${({ theme }) => theme.colors.text.primary};
  }

  .meta {
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-weight: 400;
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    line-height: 1.4;
    color: ${({ theme }) => theme.colors.text.tertiary};
    margin: 0;
  }
`;

const Outcome = styled.span<{ $yes: boolean }>`
  font-weight: 700;
  color: ${({ theme, $yes }) => ($yes ? theme.colors.semantic.success : theme.colors.semantic.danger)};
`;

const BrierDelta = styled.strong<{ $good: boolean }>`
  color: ${({ theme, $good }) => ($good ? theme.colors.semantic.success : theme.colors.semantic.danger)};
`;

// ─── Accordion (grouping) ─────────────────────────────────────────────────────

const Accordion = styled.details`
  border-top: 1px dashed ${({ theme }) => theme.colors.border.secondary};
  padding: 4px 0;

  &:first-of-type {
    border-top: none;
  }

  & > summary {
    list-style: none;
    cursor: pointer;
    padding: 6px 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    font-weight: ${({ theme }) => theme.typography.weights.medium};
    color: ${({ theme }) => theme.colors.text.secondary};
  }

  & > summary::-webkit-details-marker {
    display: none;
  }

  & > summary::before {
    content: '▸';
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    color: ${({ theme }) => theme.colors.text.tertiary};
    margin-right: 6px;
    transition: transform 0.15s ease;
    display: inline-block;
  }

  &[open] > summary::before {
    transform: rotate(90deg);
  }
`;

const GroupCount = styled.span`
  font-weight: ${({ theme }) => theme.typography.weights.normal};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

function GroupAccordion({
  defaultOpen,
  label,
  count,
  children,
}: {
  defaultOpen: boolean;
  label: string;
  count: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Accordion
      open={open}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        <span>{label}</span>
        <GroupCount>{count}</GroupCount>
      </summary>
      {children}
    </Accordion>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

function horizonLabel(f: Forecast, t: Translate): string {
  const days = typeof f.horizon.days === 'number' ? f.horizon.days : null;
  if (days === null) return '';
  if (days <= 0) return t('forecast.horizon.today');
  if (days === 1) return '1d';
  if (days < 60) return `${days}d`;
  const months = Math.round(days / 30);
  return `${months}mo`;
}

function categoryName(cat: ValueTag | null, t: Translate): string {
  if (!cat) return t('forecast.category.general');
  return t(`forecast.map.legend.${cat}` as TranslationKey);
}

function groupLabel(group: { key: string; label: string }, grouping: Grouping, t: Translate): string {
  if (grouping === 'goal') {
    return group.key === 'unassigned' ? t('forecast.group.unassigned') : group.label;
  }
  if (grouping === 'type') {
    return t(`forecast.group.type.${group.key}` as TranslationKey);
  }
  return group.label;
}

interface ResolvedRowVM {
  forecast: Forecast;
  brierContribution: number;
  outcomeYes: boolean;
}

// ─── Main component ───────────────────────────────────────────────────────────

export function ForecastQuestionPanels({ forecasts, onSelect, grouping, tab }: Props) {
  const { t } = useTranslation();
  const seasons = useGameStore(selectActiveSeasons);
  const mainQuests = useGameStore(selectQuests);
  const kgNodes = useKGStore((s) => s.nodes);

  const { openList, resolvedList } = useMemo(() => {
    const open: Forecast[] = [];
    const resolved: ResolvedRowVM[] = [];
    for (const f of forecasts) {
      if (f.resolvedAt && typeof f.actualOutcome === 'boolean') {
        const actual = f.actualOutcome ? 1 : 0;
        const diff = f.probability - actual;
        resolved.push({
          forecast: f,
          brierContribution: diff * diff,
          outcomeYes: f.actualOutcome,
        });
      } else {
        open.push(f);
      }
    }
    // Open: highest-swing first → user attention.
    open.sort((a, b) => (b.swing ?? 0) - (a.swing ?? 0));
    // Resolved: most recent first.
    resolved.sort((a, b) => (b.forecast.resolvedAt ?? '').localeCompare(a.forecast.resolvedAt ?? ''));
    return { openList: open, resolvedList: resolved };
  }, [forecasts]);

  const renderForecastCard = (f: Forecast, isTopMover: boolean) => {
    const cat = categoryForForecast(f, seasons, mainQuests);
    const dotColor = cat ? (VALUE_COLORS_HEX[cat] ?? VALUE_COLORS_HEX.adventure) : VALUE_COLORS_HEX.adventure;
    const pct = Math.round(Math.max(0, Math.min(1, f.probability)) * 100);
    const userPct = typeof f.userEstimate === 'number'
      ? Math.round(Math.max(0, Math.min(1, f.userEstimate)) * 100)
      : null;
    const horizon = horizonLabel(f, t);
    const swingPts = typeof f.swing === 'number' ? f.swing : 0;
    const isHighSwing = swingPts >= 0.6;

    return (
      <Card key={f.id} onClick={() => onSelect(f)}>
        <CardTopRow>
          <CardQuestion>{f.question}</CardQuestion>
          <CardEstimate>
            <CardEstLabel>{t('forecast.card.agent_estimate')}</CardEstLabel>
            <CardEstValue>{pct}%</CardEstValue>
            {userPct !== null && (
              <CardEstLabel>{t('forecast.card.my_estimate')} {userPct}%</CardEstLabel>
            )}
          </CardEstimate>
        </CardTopRow>

        <CardMeta>
          <CategoryDot $color={dotColor} />
          <span>{categoryName(cat, t)}</span>
          {horizon && <span>·</span>}
          {horizon && <span>{horizon}</span>}
          {swingPts > 0 && (
            <>
              <span>·</span>
              <SwingChip $high={isHighSwing}>
                ↕ {(swingPts * 100).toFixed(0)}pts
              </SwingChip>
            </>
          )}
        </CardMeta>

        <BarWrap>
          <BarKnob $left={pct} />
        </BarWrap>

        {isTopMover && f.swingAction && (
          <OneMoveHint>
            {t('forecast.card.one_move')} · {f.swingAction.description}
            <OneMoveSubline>
              → {Math.round(f.swingAction.pIfDone * 100)}% {t('forecast.card.if_done_short')}
            </OneMoveSubline>
          </OneMoveHint>
        )}
      </Card>
    );
  };

  const renderResolvedRow = (vm: ResolvedRowVM) => {
    const f = vm.forecast;
    const predictedPct = Math.round(f.probability * 100);
    const good = vm.brierContribution < 0.25;
    const sign = good ? '−' : '+';
    const magnitude = Math.abs(vm.brierContribution - 0.25).toFixed(2);
    return (
      <ResolvedRow key={f.id} onClick={() => onSelect(f)}>
        <h4>
          {f.question} — <Outcome $yes={vm.outcomeYes}>{vm.outcomeYes ? `${t('forecast.resolved.yes')} ✓` : `${t('forecast.resolved.no')} ✗`}</Outcome>
        </h4>
        <div className="meta">
          {t('forecast.resolved.predicted')} {predictedPct}% · {t('forecast.resolved.score')}{' '}
          <BrierDelta $good={good}>
            {sign}
            {magnitude}
          </BrierDelta>
        </div>
      </ResolvedRow>
    );
  };

  if (grouping === 'flat') {
    if (tab === 'open') {
      const topMovers = new Set(openList.slice(0, 3).map((f) => f.id));
      return openList.length === 0 ? (
        <Empty>{t('forecast.card.empty_open')}</Empty>
      ) : (
        <CardGrid>
          {openList.map((f) => renderForecastCard(f, topMovers.has(f.id)))}
        </CardGrid>
      );
    }
    // resolved tab
    return resolvedList.length === 0 ? (
      <Empty>{t('forecast.card.empty_resolved')}</Empty>
    ) : (
      <div>{resolvedList.map(renderResolvedRow)}</div>
    );
  }

  // ─── Grouped rendering ───────────────────────────────────────────────────────

  const allGroups: ForecastGroup[] =
    grouping === 'goal' ? groupForecastsByGoal(forecasts, kgNodes) : groupForecastsByType(forecasts);

  const resolvedVMById = new Map<string, ResolvedRowVM>();
  for (const vm of resolvedList) resolvedVMById.set(vm.forecast.id, vm);

  if (tab === 'open') {
    // For each group, sort items by swing DESC and compute maxSwing.
    const openGroups = allGroups
      .map((g) => {
        const items = g.open.slice().sort((a, b) => (b.swing ?? 0) - (a.swing ?? 0));
        const maxSwing = Math.max(...items.map((f) => f.swing ?? 0), 0);
        return { key: g.key, label: g.label, items, maxSwing };
      })
      .filter((g) => g.items.length > 0)
      // Sort groups by maxSwing DESC.
      .sort((a, b) => b.maxSwing - a.maxSwing);

    // Compute top 3 movers across all groups.
    const allOpen = openGroups.flatMap((g) => g.items);
    allOpen.sort((a, b) => (b.swing ?? 0) - (a.swing ?? 0));
    const topMovers = new Set(allOpen.slice(0, 3).map((f) => f.id));

    if (openGroups.length === 0) {
      return <Empty>{t('forecast.card.empty_open')}</Empty>;
    }

    return (
      <div>
        {openGroups.map((g, idx) => (
          <GroupAccordion key={g.key} defaultOpen={idx === 0} label={groupLabel(g, grouping, t)} count={g.items.length}>
            <CardGrid>
              {g.items.map((f) => renderForecastCard(f, topMovers.has(f.id)))}
            </CardGrid>
          </GroupAccordion>
        ))}
      </div>
    );
  }

  // resolved + grouped
  const resolvedGroups = allGroups
    .map((g) => {
      const resolvedVMs = g.resolved
        .map((f) => resolvedVMById.get(f.id))
        .filter((vm): vm is ResolvedRowVM => !!vm)
        .sort((a, b) => (b.forecast.resolvedAt ?? '').localeCompare(a.forecast.resolvedAt ?? ''));
      const maxSwing = Math.max(...g.resolved.map((f) => f.swing ?? 0), 0);
      return { key: g.key, label: g.label, resolvedVMs, maxSwing };
    })
    .filter((g) => g.resolvedVMs.length > 0)
    .sort((a, b) => b.maxSwing - a.maxSwing);

  if (resolvedGroups.length === 0) {
    return <Empty>{t('forecast.card.empty_resolved')}</Empty>;
  }

  return (
    <div>
      {resolvedGroups.map((g, idx) => (
        <GroupAccordion key={g.key} defaultOpen={idx === 0} label={groupLabel(g, grouping, t)} count={g.resolvedVMs.length}>
          {g.resolvedVMs.map(renderResolvedRow)}
        </GroupAccordion>
      ))}
    </div>
  );
}
