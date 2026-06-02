/**
 * ForecastBoard — top-level /forecast page.
 *
 * Layout (spatial-trajectory redesign):
 *   1. Page header (title + subtitle + calibration chip/ring)
 *   2. TrajectoryMap (full width)
 *   3. MainGrid: left = tab+grouping controls + question panels; right = KnowledgePanel sticky rail
 *   4. ForecastDetailModal
 *
 * Forecasts come from runs/forecasts/board.json via the bridge.
 */

import { useMemo, useState } from 'react';
import styled from 'styled-components';
import type { Forecast, ForecastBoard as ForecastBoardData } from '../../types/forecast';
import { useBridgeJSON } from '../../hooks/useBridgeJSON';
import { BRIDGE_URL, bridgeHeaders } from '../../lib/bridge';
import { useTranslation } from '../../lib/i18n/useTranslation';
import { ForecastDetailModal } from './ForecastDetailModal';
import { TrajectoryMap } from './TrajectoryMap';
import { ForecastQuestionPanels } from './ForecastQuestionPanels';
import { ForecastGroupingToggle } from './ForecastGroupingToggle';
import { KnowledgePanel } from './KnowledgePanel';
import { CalibrationRing } from './CalibrationRing';
import type { Grouping } from './forecast-grouping';
import { computeCalibration, brierToRingFill } from './calibration';

// ---------------------------------------------------------------------------
// Styled components
// ---------------------------------------------------------------------------

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 1400px;
  margin: 0 auto;
`;

const Header = styled.div`
  margin-bottom: 2px;
`;

const Heading = styled.h2`
  margin: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Subheading = styled.div`
  margin-top: 6px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
  line-height: 1.5;
`;

const MetaRow = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
  align-items: center;
`;

const Empty = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  border: 1px dashed ${({ theme }) => theme.colors.border.primary};
  border-radius: 8px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const HelpBox = styled.pre`
  margin: 0;
  padding: 12px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.primary};
  white-space: pre-wrap;
  word-break: break-word;
  overflow-x: auto;
`;

const MainGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 322px;
  gap: 22px;
  align-items: start;

  @media (max-width: 980px) {
    grid-template-columns: 1fr;
  }
`;

const RightRail = styled.aside`
  position: sticky;
  top: 76px;

  @media (max-width: 980px) {
    position: static;
  }
`;

const ControlsRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
`;

const QuestionListPane = styled.div`
  max-height: clamp(360px, calc(100vh - 240px), 560px);
  overflow-y: auto;
  padding-right: 6px;
  scrollbar-gutter: stable;
  overscroll-behavior: contain;

  @media (max-width: 980px) {
    max-height: 62vh;
  }

  @media (max-width: 680px) {
    max-height: 58vh;
  }
`;

const CalibrationLockedChip = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.secondary};
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border: 1px solid ${({ theme }) => theme.colors.accent.gold};
  border-radius: ${({ theme }) => theme.borderRadius.full};
  padding: 2px 8px;
`;

// ---------------------------------------------------------------------------
// ForecastTabs — connected pill pair
// ---------------------------------------------------------------------------

interface ForecastTabsProps {
  tab: 'open' | 'resolved';
  onTabChange: (t: 'open' | 'resolved') => void;
  openCount: number;
  resolvedCount: number;
}

const TabGroup = styled.div`
  display: flex;
  align-items: center;
`;

const TabButton = styled.button<{ $active: boolean; $side: 'left' | 'right' }>`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme, $active }) =>
    $active ? theme.typography.weights.medium : theme.typography.weights.normal};
  padding: 4px 12px;
  border: 1px solid
    ${({ theme, $active }) =>
      $active ? theme.colors.accent.purple : theme.colors.border.secondary};
  background: ${({ theme, $active }) =>
    $active ? `${theme.colors.accent.purple}26` : theme.colors.bg.tertiary};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.accent.purple : theme.colors.text.secondary};
  cursor: pointer;
  border-radius: ${({ $side }) =>
    $side === 'left' ? '999px 0 0 999px' : '0 999px 999px 0'};
  /* Collapse shared border */
  margin-left: ${({ $side }) => ($side === 'right' ? '-1px' : '0')};
  transition: background 0.12s, color 0.12s, border-color 0.12s;
  position: relative;
  z-index: ${({ $active }) => ($active ? 1 : 0)};

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 2px;
    z-index: 2;
  }
`;

function ForecastTabs({ tab, onTabChange, openCount, resolvedCount }: ForecastTabsProps) {
  const { t } = useTranslation();

  return (
    <TabGroup role="tablist" aria-label={t('forecast.tab.aria')}>
      <TabButton
        type="button"
        role="tab"
        aria-selected={tab === 'open'}
        $active={tab === 'open'}
        $side="left"
        onClick={() => onTabChange('open')}
      >
        {t('forecast.tab.open')} ({openCount})
      </TabButton>
      <TabButton
        type="button"
        role="tab"
        aria-selected={tab === 'resolved'}
        $active={tab === 'resolved'}
        $side="right"
        onClick={() => onTabChange('resolved')}
      >
        {t('forecast.tab.resolved')} ({resolvedCount})
      </TabButton>
    </TabGroup>
  );
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const COMMAND = 'node scripts/cli/priaxis-cli.js forecast';

function formatGeneratedAt(iso: string): string {
  return iso.slice(0, 16).replace('T', ' ');
}

// ---------------------------------------------------------------------------
// ForecastBoard
// ---------------------------------------------------------------------------

export function ForecastBoard() {
  const { t } = useTranslation();
  const { data, status, error, reload } = useBridgeJSON<ForecastBoardData>('/api/game/forecasts/board');
  const [selected, setSelected] = useState<Forecast | null>(null);
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const [grouping, setGrouping] = useState<Grouping>('flat');

  const forecasts = useMemo(() => data?.forecasts ?? [], [data]);

  const calibration = useMemo(() => computeCalibration(forecasts), [forecasts]);
  const openCount = useMemo(() => forecasts.filter((f) => !f.resolvedAt).length, [forecasts]);
  const resolvedCount = useMemo(() => forecasts.filter((f) => !!f.resolvedAt).length, [forecasts]);

  const boardReady = status === 'ok' && !!data;

  const handleUserEstimateChange = async (forecastId: string, userEstimate: number) => {
    const res = await fetch(`${BRIDGE_URL}/api/game/forecasts/${encodeURIComponent(forecastId)}/user-estimate`, {
      method: 'PATCH',
      headers: bridgeHeaders(),
      body: JSON.stringify({ userEstimate }),
    });
    if (!res.ok) throw new Error(`bridge returned ${res.status}`);
    const json = (await res.json()) as { forecast: Forecast };
    setSelected(json.forecast);
    void reload();
  };

  const handleForecastResolution = async (forecastId: string, actualOutcome: boolean) => {
    const res = await fetch(`${BRIDGE_URL}/api/game/forecasts/${encodeURIComponent(forecastId)}/resolution`, {
      method: 'PATCH',
      headers: bridgeHeaders(),
      body: JSON.stringify({ actualOutcome }),
    });
    if (!res.ok) throw new Error(`bridge returned ${res.status}`);
    const json = (await res.json()) as { forecast: Forecast };
    setSelected(json.forecast);
    void reload();
  };

  return (
    <Page>
      <Header>
        <Heading>🔮 {t('forecast.board.heading')}</Heading>
        <Subheading>{t('forecast.board.subheading')}</Subheading>
      </Header>

      {status === 'loading' && <MetaRow>{t('forecast.board.loading')}</MetaRow>}
      {status === 'error' && <MetaRow>{t('forecast.board.error', { msg: error ?? '' })}</MetaRow>}
      {status === 'missing' && (
        <Empty>
          <span>{t('forecast.board.empty')}</span>
          <HelpBox>{COMMAND}</HelpBox>
        </Empty>
      )}

      {boardReady && data && (
        <>
          <MetaRow>
            {resolvedCount > 0 ? (
              <CalibrationRing
                brier={calibration.brier}
                fill={brierToRingFill(calibration.brier)}
              />
            ) : (
              <CalibrationLockedChip>{t('forecast.board.calibration_locked')}</CalibrationLockedChip>
            )}
            <span>{t('forecast.board.generated', { time: formatGeneratedAt(data.generatedAt) })}</span>
          </MetaRow>

          <TrajectoryMap
            forecasts={data.forecasts}
            calibration={calibration}
            onSelect={setSelected}
          />

          <MainGrid>
            <div>
              <ControlsRow>
                <ForecastTabs
                  tab={tab}
                  onTabChange={setTab}
                  openCount={openCount}
                  resolvedCount={resolvedCount}
                />
                <ForecastGroupingToggle value={grouping} onChange={setGrouping} />
              </ControlsRow>
              <QuestionListPane>
                <ForecastQuestionPanels
                  forecasts={data.forecasts}
                  onSelect={setSelected}
                  grouping={grouping}
                  tab={tab}
                />
              </QuestionListPane>
            </div>
            <RightRail>
              <KnowledgePanel />
            </RightRail>
          </MainGrid>

          <ForecastDetailModal
            forecast={selected}
            isOpen={!!selected}
            onClose={() => setSelected(null)}
            onUserEstimateChange={handleUserEstimateChange}
            onResolveForecast={handleForecastResolution}
          />

          <MetaRow>{t('forecast.board.regenerate_hint')}</MetaRow>
          <HelpBox>{COMMAND}</HelpBox>
        </>
      )}
    </Page>
  );
}
