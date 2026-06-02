/**
 * CalibrationRing — small SVG ring showing Brier score for resolved forecasts.
 *
 * Default size 44px (inline next to the map title). Pass `size={84}` for a hero variant.
 */

import styled from 'styled-components';
import { useTranslation } from '../../lib/i18n/useTranslation';

interface Props {
  /** Brier score (0 = perfect, 1 = worst). `null` if no resolved forecasts. */
  brier: number | null;
  /** 0..1 — how much of the ring to fill. Computed via brierToRingFill. */
  fill: number;
  size?: number;
}

const Wrap = styled.div<{ $size: number }>`
  position: relative;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  flex-shrink: 0;
  color: ${({ theme }) => theme.colors.accent.purple};
`;

const Svg = styled.svg`
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
`;

const Center = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
`;

const Value = styled.strong<{ $size: number }>`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-weight: 700;
  font-size: ${({ $size }) => Math.max(11, Math.round($size * 0.27))}px;
  line-height: 1;
  color: ${({ theme }) => theme.colors.accent.purple};
`;

const Label = styled.small<{ $size: number }>`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-weight: 400;
  font-size: ${({ $size }) => Math.max(7, Math.round($size * 0.16))}px;
  line-height: 1;
  margin-top: 2px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

export function CalibrationRing({ brier, fill, size = 44 }: Props) {
  const { t } = useTranslation();
  const dash = Math.round(Math.max(0, Math.min(1, fill)) * 100);
  const display = brier === null ? '—' : brier.toFixed(2);
  return (
    <Wrap $size={size} title={brier === null ? t('forecast.calibration.none') : t('forecast.calibration.brier', { score: display })}>
      <Svg viewBox="0 0 36 36" aria-hidden>
        <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeOpacity={0.15} strokeWidth="3" />
        <circle
          cx="18"
          cy="18"
          r="15.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeDasharray={`${dash} 100`}
          strokeLinecap="round"
        />
      </Svg>
      <Center>
        <Value $size={size}>{display}</Value>
        <Label $size={size}>{t('forecast.calibration.label')}</Label>
      </Center>
    </Wrap>
  );
}
