import styled from 'styled-components';
import { VALUE_TAGS, type ValueTag } from '../../../types/reflection';
import { VALUE_COLORS_HEX } from '../value-colors';
import { useTranslation, type TranslationKey } from '../../../lib/i18n/useTranslation';

interface Props {
  shareByValue: Record<ValueTag, number>;
  unassignedShare?: number;
}

const Wrap = styled.div`
  padding: 12px 14px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 10px;
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.semibold};
  line-height: 1;
  color: ${({ theme }) => theme.colors.text.tertiary};
  letter-spacing: 0.06em;
  text-transform: uppercase;
  margin-bottom: 10px;
`;

const Bar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 7px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.medium};
  line-height: 1;

  & .name {
    width: 70px;
  }

  & .track {
    flex: 1;
    height: 8px;
    background: ${({ theme }) => theme.colors.border.secondary};
    border-radius: 4px;
    overflow: hidden;
  }

  & .fill {
    height: 100%;
    border-radius: 4px;
  }

  & .pct {
    width: 32px;
    text-align: right;
    color: ${({ theme }) => theme.colors.text.secondary};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
  }
`;

const UnassignedBar = styled(Bar)`
  & .name {
    color: ${({ theme }) => theme.colors.text.tertiary};
  }

  & .fill {
    background: ${({ theme }) => theme.colors.text.tertiary};
  }
`;

export function ValueAllocationChart({ shareByValue, unassignedShare }: Props) {
  const { t } = useTranslation();
  const rows = [...VALUE_TAGS].sort(
    (a, b) => (shareByValue[b] ?? 0) - (shareByValue[a] ?? 0),
  );
  const unassignedPct = Math.round((unassignedShare ?? 0) * 100);
  return (
    <Wrap>
      <Title>{t('reflection.value.allocation_title')}</Title>
      {rows.map((v) => {
        const pct = Math.round((shareByValue[v] ?? 0) * 100);
        return (
          <Bar key={v}>
            <span className="name" style={{ color: VALUE_COLORS_HEX[v] }}>
              {t(`reflection.value.${v}` as TranslationKey)}
            </span>
            <span className="track">
              <span
                className="fill"
                style={{ width: `${pct}%`, background: VALUE_COLORS_HEX[v] }}
              />
            </span>
            <span className="pct">{pct}%</span>
          </Bar>
        );
      })}
      {unassignedShare !== undefined && unassignedShare > 0 && (
        <UnassignedBar>
          <span className="name">{t('reflection.value.unassigned')}</span>
          <span className="track">
            <span className="fill" style={{ width: `${unassignedPct}%` }} />
          </span>
          <span className="pct">{unassignedPct}%</span>
        </UnassignedBar>
      )}
    </Wrap>
  );
}

export default ValueAllocationChart;
