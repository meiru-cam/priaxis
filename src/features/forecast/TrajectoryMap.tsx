/**
 * TrajectoryMap — spatial canvas where each forecast is a marker.
 *
 *   X-axis: time horizon (today → 12 months, clamped). Beyond 12mo flattens to right edge.
 *   Y-axis: likelihood — the agent's P(yes), high at top, low at bottom.
 *   Color : owning season's value tag.
 *   Size  : fixed.
 *
 * Hover/click a marker → label tooltip; click → opens the detail modal upstream
 * via the `onSelect` callback.
 */

import { useMemo } from 'react';
import styled, { keyframes, useTheme } from 'styled-components';
import type { Forecast } from '../../types/forecast';
import type { MainQuest, Season } from '../../types/task';
import type { ValueTag } from '../../types/reflection';
import { useTranslation } from '../../lib/i18n/useTranslation';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useGameStore } from '../../stores';
import { selectQuests, selectActiveSeasons } from '../../stores/selectors';
import { VALUE_COLORS_HEX } from '../reflection/value-colors';
import { categoryForForecast } from './forecast-category';
import { CalibrationRing } from './CalibrationRing';
import type { CalibrationSummary } from './calibration';
import { brierToRingFill } from './calibration';

const HORIZON_DAYS = 365;
const VERTICAL_LABEL_FLIP = 0.35; // markers above this Y % render label above (otherwise below)
const HIGH_SWING_THRESHOLD = 0.6;

// Sqrt scaling so short-horizon markers (1-30 days) don't pile up on the left.
// 14d → 20% of axis; 90d → 50%; 365d → 100%.
function horizonProgress(days: number): number {
  const clamped = Math.max(0, Math.min(HORIZON_DAYS, days));
  return Math.sqrt(clamped / HORIZON_DAYS);
}

interface Props {
  forecasts: Forecast[];
  calibration: CalibrationSummary;
  onSelect: (f: Forecast) => void;
}

const Wrap = styled.div`
  position: relative;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 14px;
  padding: 14px 16px 18px;
  overflow: hidden;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 0 0 4px;
`;

const Title = styled.h3`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-weight: 600;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  line-height: 1;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Subtitle = styled.span`
  color: ${({ theme }) => theme.colors.accent.purple};
  font-weight: 500;
  margin-left: 8px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
`;

const Desc = styled.p`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-weight: 400;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  line-height: 1.4;
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin: 0 0 10px;
`;

const Canvas = styled.div`
  position: relative;
  width: 100%;
  height: 460px;
  border-radius: 10px;
  overflow: hidden;
  background:
    radial-gradient(ellipse at 18% 78%, rgba(133, 153, 0, 0.18) 0%, transparent 38%),
    radial-gradient(ellipse at 82% 32%, rgba(108, 113, 196, 0.16) 0%, transparent 42%),
    radial-gradient(ellipse at 55% 55%, rgba(38, 139, 210, 0.1) 0%, transparent 55%),
    ${({ theme }) => theme.colors.bg.tertiary};
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
`;

const GridSvg = styled.svg`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0.45;
  pointer-events: none;
`;

const AxisLabel = styled.span<{ $vertical?: boolean }>`
  position: absolute;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-weight: 500;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  line-height: 1;
  color: ${({ theme }) => theme.colors.text.tertiary};
  letter-spacing: 0.06em;
  text-transform: uppercase;
  pointer-events: none;
  ${({ $vertical }) => ($vertical ? 'writing-mode: vertical-rl;' : '')}
`;

const Legend = styled.div`
  position: absolute;
  right: 12px;
  top: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px 10px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 8px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 400;
  line-height: 1;
  color: ${({ theme }) => theme.colors.text.tertiary};
  max-width: calc(100% - 24px);
  z-index: 3;
`;

const LegendSwatch = styled.span<{ $color: string }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;

  &::before {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${({ $color }) => $color};
    display: inline-block;
  }
`;

const LegendRow = styled.div`
  display: flex;
  gap: 10px;
  align-items: center;
  width: 100%;
  flex-wrap: wrap;

  @media (max-width: 680px) {
    flex-wrap: wrap;
  }
`;

const LegendHighSwing = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
`;

const LegendHighSwingDot = styled.span<{ $color: string }>`
  position: relative;
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  box-shadow: 0 0 0 3px ${({ $color }) => $color}55;
`;

const pulseKeyframes = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.7; transform: scale(1.2); }
`;

const YouAreHere = styled.div`
  position: absolute;
  left: 9%;
  top: 60%;
  transform: translate(-50%, -50%);
  pointer-events: none;
`;

const YouAreHereCore = styled.div`
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.accent.purple};
  box-shadow:
    0 0 0 5px ${({ theme }) => theme.colors.accent.purple}40,
    0 0 0 12px ${({ theme }) => theme.colors.accent.purple}1f;
  animation: ${pulseKeyframes} 2s ease-in-out infinite;
`;

const YouAreHereLabel = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-weight: 600;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  line-height: 1;
  color: ${({ theme }) => theme.colors.accent.purple};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  margin-top: 8px;
  text-align: center;
  position: absolute;
  left: 50%;
  top: 16px;
  white-space: nowrap;
  transform: translateX(-50%);
`;

const Marker = styled.button<{
  $color: string;
  $left: number;
  $top: number;
  $below: boolean;
  $labelLeft: boolean;
}>`
  position: absolute;
  left: ${({ $left }) => $left}%;
  top: ${({ $top }) => $top}%;
  transform: translate(-50%, -50%);
  cursor: pointer;
  background: transparent;
  border: none;
  padding: 0;
  z-index: 2;

  .glyph {
    position: relative;
    width: 28px;
    height: 28px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    filter: drop-shadow(${({ theme }) => theme.shadows.sm});
    transition: transform 0.2s ease;
  }

  .glyph .circle-marker {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: ${({ $color }) => $color};
    border: 2px solid transparent;
  }

  .glyph .value {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-weight: 700;
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    line-height: 1;
    color: #ffffff;
    pointer-events: none;
    z-index: 1;
  }

  &:hover .glyph {
    transform: scale(1.12);
  }

  .label {
    position: absolute;
    left: 36px;
    top: 50%;
    transform: translateY(-50%);
    white-space: nowrap;
    padding: 4px 8px;
    background: ${({ theme }) => theme.colors.bg.tertiary};
    border: 1px solid ${({ theme }) => theme.colors.border.primary};
    border-radius: 6px;
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-weight: 500;
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    line-height: 1.3;
    color: ${({ theme }) => theme.colors.text.primary};
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.15s ease;
    z-index: 4;
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  ${({ $below }) =>
    $below
      ? `
    .label {
      left: 50%;
      top: auto;
      bottom: 36px;
      transform: translateX(-50%);
    }
  `
      : ''}

  ${({ $labelLeft, $below }) =>
    $labelLeft && !$below
      ? `
    .label {
      left: auto;
      right: 36px;
      transform: translateY(-50%);
    }
  `
      : ''}

  .label small {
    display: block;
    font-weight: 400;
    color: ${({ theme }) => theme.colors.text.tertiary};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    margin-top: 1px;
  }

  &:hover .label,
  &:focus-visible .label {
    opacity: 1;
  }

  &:focus-visible .glyph {
    transform: scale(1.12);
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 3px;
    border-radius: 4px;
  }
`;

const HighSwingRing = styled.span<{ $color: string }>`
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  box-shadow: 0 0 0 3px ${({ $color }) => $color}55;
  pointer-events: none;
`;

const Empty = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  pointer-events: none;
`;

interface PlottedMarker {
  forecast: Forecast;
  left: number; // 0..100
  top: number; // 0..100
  color: string;
  category: ValueTag | null;
  below: boolean;
  labelLeft: boolean;
  highSwing: boolean;
}

/**
 * Layout: keep markers inside an inset rect so they don't crash into the axis
 * labels, the legend (top-right), or the "you are here" anchor (left edge).
 *
 * Y_MIN reserves vertical space for the two-row legend (color swatches + type
 * glyphs) anchored to the top-right of the canvas. Raise it if the legend
 * gains more rows.
 */
const X_MIN = 22;
const X_MAX = 92;
const Y_MIN = 20;
const Y_MAX = 86;

// Tooltip flip thresholds (in 0..100 coordinate space)
const HORIZONTAL_FLIP_THRESHOLD = 64; // x > 64 → render label to the left
const UPPER_FLIP_THRESHOLD = 22;      // y < 22 → render label below (near top of canvas)

function plotMarkers(
  forecasts: Forecast[],
  seasons: Season[],
  quests: MainQuest[],
  uncategorizedColor: string,
): PlottedMarker[] {
  return forecasts
    .filter((f) => !f.resolvedAt)
    .map<PlottedMarker>((f) => {
      const x = X_MIN + horizonProgress(f.horizon.days) * (X_MAX - X_MIN);
      const yProb = Math.max(0, Math.min(1, f.probability));
      // High likelihood at top → invert.
      const y = Y_MIN + (1 - yProb) * (Y_MAX - Y_MIN);
      const category = categoryForForecast(f, seasons, quests);
      const color = category ? VALUE_COLORS_HEX[category] : uncategorizedColor;

      // Tooltip flip logic
      const labelLeft = x > HORIZONTAL_FLIP_THRESHOLD;
      const nearTop = y < UPPER_FLIP_THRESHOLD;
      // If near top → show below (flip the normal above-threshold rule)
      // Otherwise use standard VERTICAL_LABEL_FLIP
      const below = nearTop ? true : y / 100 < VERTICAL_LABEL_FLIP;

      // High swing: swing >= 0.6
      const highSwing = typeof f.swing === 'number' && f.swing >= HIGH_SWING_THRESHOLD;

      return {
        forecast: f,
        left: x,
        top: y,
        color,
        category,
        below,
        labelLeft,
        highSwing,
      };
    });
}

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

function deadlineLabel(f: Forecast, t: Translate): string {
  if (!f.horizon.until) return t('forecast.map.deadline.horizon', { days: f.horizon.days });
  const date = new Date(f.horizon.until);
  if (Number.isNaN(date.getTime())) return t('forecast.map.deadline.horizon', { days: f.horizon.days });
  return t('forecast.map.deadline.by', { date: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) });
}

function typeLabel(type: Forecast['type'], t: Translate): string {
  switch (type) {
    case 'quest':
      return t('forecast.group.type.quest');
    case 'task':
      return t('forecast.group.type.task');
    case 'habit':
      return t('forecast.group.type.habit');
    case 'season':
      return t('forecast.group.type.season');
    case 'life':
      return t('forecast.group.type.life');
    case 'conditional':
      return t('forecast.group.type.conditional');
    default:
      return t('forecast.group.type.forecast');
  }
}

function categoryLabel(cat: ValueTag | null, t: Translate): string {
  if (!cat) return '';
  return t(`forecast.map.legend.${cat}` as TranslationKey);
}

export function TrajectoryMap({ forecasts, calibration, onSelect }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const seasons = useGameStore(selectActiveSeasons);
  const mainQuests = useGameStore(selectQuests);

  const uncategorizedColor = theme.colors.text.tertiary;

  const markers = useMemo(
    () => plotMarkers(forecasts, seasons, mainQuests, uncategorizedColor),
    [forecasts, seasons, mainQuests, uncategorizedColor],
  );

  const ringFill = brierToRingFill(calibration.brier);

  return (
    <Wrap>
      <TitleRow>
        <Title>
          {t('forecast.map.title')}
          <Subtitle>{t('forecast.map.subtitle')}</Subtitle>
        </Title>
        {calibration.resolvedCount > 0 && (
          <CalibrationRing brier={calibration.brier} fill={ringFill} />
        )}
      </TitleRow>
      <Desc>{t('forecast.map.description')}</Desc>
      <Canvas>
        <GridSvg viewBox="0 0 100 100" preserveAspectRatio="none">
          <line
            x1="0"
            y1="50"
            x2="100"
            y2="50"
            stroke="currentColor"
            strokeOpacity={0.25}
            strokeDasharray="1.2 1.2"
            strokeWidth="0.15"
          />
          {[25, 50, 75].map((x) => (
            <line
              key={x}
              x1={x}
              y1="0"
              x2={x}
              y2="100"
              stroke="currentColor"
              strokeOpacity={0.18}
              strokeDasharray="1.2 1.2"
              strokeWidth="0.15"
            />
          ))}
        </GridSvg>

        <AxisLabel style={{ left: 16, bottom: 8 }}>{t('forecast.map.axis.now')}</AxisLabel>
        <AxisLabel style={{ left: '50%', bottom: 8, transform: 'translateX(-50%)' }}>{t('forecast.map.axis.six_months')}</AxisLabel>
        <AxisLabel style={{ right: 12, bottom: 8 }}>{t('forecast.map.axis.twelve_months')}</AxisLabel>
        <AxisLabel $vertical style={{ left: 8, top: 8 }}>
          {t('forecast.map.axis.high_likelihood')}
        </AxisLabel>
        <AxisLabel $vertical style={{ left: 8, bottom: 28 }}>
          {t('forecast.map.axis.low_likelihood')}
        </AxisLabel>

        <YouAreHere>
          <YouAreHereCore />
          <YouAreHereLabel>{t('forecast.map.you_are_here')}</YouAreHereLabel>
        </YouAreHere>

        {markers.length === 0 ? (
          <Empty>{t('forecast.map.empty_open')}</Empty>
        ) : (
          markers.map((m) => (
            <Marker
              key={m.forecast.id}
              $color={m.color}
              $left={m.left}
              $top={m.top}
              $below={m.below}
              $labelLeft={m.labelLeft}
              onClick={() => onSelect(m.forecast)}
              aria-label={t('forecast.map.marker_aria', {
                question: m.forecast.question,
                p: Math.round(m.forecast.probability * 100),
              })}
            >
              <span className="glyph">
                {m.highSwing && <HighSwingRing $color={m.color} />}
                <span className="circle-marker" />
                <span className="value">{Math.round(m.forecast.probability * 100)}%</span>
              </span>
              <span className="label">
                {m.forecast.question}
                <small>
                  {typeLabel(m.forecast.type, t)} · {deadlineLabel(m.forecast, t)}
                  {m.category ? ` · ${categoryLabel(m.category, t)}` : ''}
                </small>
              </span>
            </Marker>
          ))
        )}

        <Legend>
          <LegendRow>
            <LegendSwatch $color={VALUE_COLORS_HEX.career}>{t('forecast.map.legend.career')}</LegendSwatch>
            <LegendSwatch $color={VALUE_COLORS_HEX.curiosity}>{t('forecast.map.legend.curiosity')}</LegendSwatch>
            <LegendSwatch $color={VALUE_COLORS_HEX.connect}>{t('forecast.map.legend.connect')}</LegendSwatch>
            <LegendSwatch $color={VALUE_COLORS_HEX.finance}>{t('forecast.map.legend.finance')}</LegendSwatch>
            <LegendSwatch $color={VALUE_COLORS_HEX.adventure}>{t('forecast.map.legend.adventure')}</LegendSwatch>
          </LegendRow>
          <LegendRow>
            <LegendHighSwing>
              <LegendHighSwingDot $color={VALUE_COLORS_HEX.curiosity} />
              {t('forecast.map.legend.high_swing')}
            </LegendHighSwing>
          </LegendRow>
        </Legend>
      </Canvas>
    </Wrap>
  );
}
