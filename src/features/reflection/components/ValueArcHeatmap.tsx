import { Fragment } from 'react';
import styled from 'styled-components';
import type { ValueArcData } from '../../../types/reflection';
import { VALUE_COLORS_RGB } from '../value-colors';
import { useTranslation, type TranslationKey } from '../../../lib/i18n/useTranslation';

interface Props {
  data: ValueArcData;
  /** 0–11. Cells past this index render at half opacity. */
  currentMonthIndex: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const Grid = styled.div`
  display: grid;
  grid-template-columns: 100px repeat(12, 1fr);
  gap: 4px;

  & .mon {
    text-align: center;
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    font-weight: ${({ theme }) => theme.typography.weights.medium};
    line-height: 1;
    color: ${({ theme }) => theme.colors.text.tertiary};
    padding-bottom: 6px;
  }

  & .lbl {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    font-weight: ${({ theme }) => theme.typography.weights.medium};
    line-height: 1.2;
    color: ${({ theme }) => theme.colors.text.primary};
  }

  & .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  & .cell {
    aspect-ratio: 1.4;
    border-radius: 3px;
  }

  & .cell.now {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 1px;
  }
`;

export function ValueArcHeatmap({ data, currentMonthIndex }: Props) {
  const { t } = useTranslation();
  return (
    <Grid>
      <div />
      {MONTHS.map((m) => (
        <div key={m} className="mon">
          {m}
        </div>
      ))}
      {data.rows.map((row) => {
        const max = Math.max(1, ...row.monthlyXp);
        return (
          <Fragment key={`row-${row.value}`}>
            <div className="lbl">
              <span
                className="dot"
                style={{ background: `rgb(${VALUE_COLORS_RGB[row.value]})` }}
              />
              {t(`reflection.value.${row.value}` as TranslationKey)}
            </div>
            {row.monthlyXp.map((xp, i) => {
              const intensity = xp / max;
              const future = i > currentMonthIndex;
              return (
                <div
                  key={`${row.value}-${i}`}
                  className={`cell${i === currentMonthIndex ? ' now' : ''}`}
                  style={{
                    background: `rgba(${VALUE_COLORS_RGB[row.value]}, ${intensity * 0.9 + 0.05})`,
                    opacity: future ? 0.4 : 1,
                  }}
                />
              );
            })}
          </Fragment>
        );
      })}
    </Grid>
  );
}

export default ValueArcHeatmap;
