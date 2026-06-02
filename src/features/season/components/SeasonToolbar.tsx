import styled, { useTheme } from 'styled-components';
import { getCategoryColor } from '../../../lib/category-colors';

export type ViewMode = 'story' | 'grid';

interface Props {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  availableValues: string[];
  selectedValues: string[];
  onSelectedValuesChange: (values: string[]) => void;
}

const Bar = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
`;

const Seg = styled.div`
  display: inline-flex;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 8px;
  padding: 3px;
  gap: 2px;
`;

const SegBtn = styled.button<{ $on: boolean }>`
  background: ${({ $on, theme }) => ($on ? theme.colors.accent.purple : 'transparent')};
  color: ${({ $on, theme }) => ($on ? '#fdf6e3' : theme.colors.text.secondary)};
  border: none;
  padding: 6px 12px;
  border-radius: 6px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ theme }) => theme.typography.weights.medium};
  line-height: 1;
  cursor: pointer;
`;

const Chips = styled.div`
  display: inline-flex;
  gap: 6px;
  flex-wrap: wrap;
`;

const Chip = styled.button<{ $color: string; $on: boolean }>`
  background: ${({ $color, $on }) => ($on ? $color : 'transparent')};
  color: ${({ $on, theme }) => ($on ? '#fdf6e3' : theme.colors.text.secondary)};
  border: 1px solid ${({ $color }) => $color};
  border-radius: 9999px;
  padding: 4px 12px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.medium};
  line-height: 1;
  cursor: pointer;
  text-transform: capitalize;
`;

export function SeasonToolbar({
  viewMode,
  onViewModeChange,
  availableValues,
  selectedValues,
  onSelectedValuesChange,
}: Props) {
  const theme = useTheme();

  function toggleValue(v: string) {
    if (selectedValues.includes(v)) {
      onSelectedValuesChange(selectedValues.filter((x) => x !== v));
    } else {
      onSelectedValuesChange([...selectedValues, v]);
    }
  }

  return (
    <Bar>
      <Seg>
        <SegBtn $on={viewMode === 'story'} onClick={() => onViewModeChange('story')}>
          🗺 Story map
        </SegBtn>
        <SegBtn $on={viewMode === 'grid'} onClick={() => onViewModeChange('grid')}>
          ▦ Card grid
        </SegBtn>
      </Seg>
      <Chips>
        {availableValues.map((v) => (
          <Chip
            key={v}
            $color={getCategoryColor(theme, v)}
            $on={selectedValues.includes(v)}
            onClick={() => toggleValue(v)}
          >
            {v}
          </Chip>
        ))}
      </Chips>
    </Bar>
  );
}
