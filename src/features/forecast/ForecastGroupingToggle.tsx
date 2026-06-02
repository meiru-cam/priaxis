import styled from 'styled-components';
import { useTranslation } from '../../lib/i18n/useTranslation';
import type { Grouping } from './forecast-grouping';

interface Props {
  value: Grouping;
  onChange: (g: Grouping) => void;
}

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const Label = styled.span`
  margin-right: 2px;
`;

const SegmentedContainer = styled.div`
  display: inline-flex;
  border-radius: ${({ theme }) => theme.borderRadius.md};
  overflow: hidden;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
`;

const Segment = styled.button<{ $active: boolean }>`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 500;
  padding: 5px 10px;
  border: none;
  border-left: 1px solid ${({ theme }) => theme.colors.border.secondary};
  background: ${({ theme, $active }) =>
    $active ? `${theme.colors.accent.purple}26` : theme.colors.bg.tertiary};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.accent.purple : theme.colors.text.secondary};
  cursor: pointer;
  transition: background 0.12s, color 0.12s;
  outline: none;
  position: relative;

  &:first-child {
    border-left: none;
  }

  &:hover:not([aria-checked='true']) {
    background: ${({ theme }) => theme.colors.bg.secondary};
    color: ${({ theme }) => theme.colors.text.primary};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: -2px;
    z-index: 1;
  }
`;

const OPTIONS: { value: Grouping; labelKey: 'forecast.group.all' | 'forecast.group.by_goal' | 'forecast.group.by_type' }[] = [
  { value: 'flat', labelKey: 'forecast.group.all' },
  { value: 'goal', labelKey: 'forecast.group.by_goal' },
  { value: 'type', labelKey: 'forecast.group.by_type' },
];

export function ForecastGroupingToggle({ value, onChange }: Props) {
  const { t } = useTranslation();

  return (
    <Row role="radiogroup" aria-label={t('forecast.controls.group_aria')}>
      <Label>{t('forecast.controls.group_label')}</Label>
      <SegmentedContainer>
        {OPTIONS.map((opt) => (
          <Segment
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={value === opt.value}
            $active={value === opt.value}
            onClick={() => onChange(opt.value)}
          >
            {t(opt.labelKey)}
          </Segment>
        ))}
      </SegmentedContainer>
    </Row>
  );
}
