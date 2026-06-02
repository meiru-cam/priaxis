import styled from 'styled-components';
import { ImeSafeInputBase } from '../../components/ui';

export const PageContainer = styled.div`
  max-width: 1400px;
  margin: 0 auto;
`;

export const PageHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  flex-wrap: wrap;
  gap: 16px;
`;

export const PageTitle = styled.h2`
  margin: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  color: ${({ theme }) => theme.colors.text.primary};
`;

export const HeaderActions = styled.div`
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
`;

export const ViewToggle = styled.div`
  display: flex;
  gap: 0;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 8px;
  overflow: hidden;
`;

export const ViewButton = styled.button<{ $active: boolean }>`
  padding: 8px 16px;
  border: none;
  background: ${({ theme, $active }) =>
    $active ? theme.colors.accent.purple : 'transparent'};
  color: ${({ theme, $active }) =>
    $active ? 'white' : theme.colors.text.secondary};
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: ${({ theme }) => theme.typography.sizes.sm};

  &:hover {
    background: ${({ theme, $active }) =>
    $active ? theme.colors.accent.purple : theme.colors.bg.tertiary};
  }
`;

export const QuickAddForm = styled.div`
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  margin-bottom: 18px;
  align-items: center;
  overflow-x: auto;
  padding: 12px 14px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 12px;
`;

export const VisuallyHiddenLabel = styled.label`
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  border: 0;
  clip: rect(0 0 0 0);
  overflow: hidden;
  white-space: nowrap;
`;

export const QuickInput = styled(ImeSafeInputBase)`
  flex: 1.2;
  min-width: 180px;
  padding: 10px 14px;
  background: ${({ theme }) => theme.colors.input.bg};
  border: 1px solid ${({ theme }) => theme.colors.input.border};
  border-radius: 8px;
  color: ${({ theme }) => theme.colors.input.text};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  transition: all 0.2s ease;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.accent.purple};
    box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.1);
  }

  &::placeholder {
    color: ${({ theme }) => theme.colors.input.placeholder};
  }
`;

export const QuickSelect = styled.select`
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.input.bg};
  border: 1px solid ${({ theme }) => theme.colors.input.border};
  border-radius: 8px;
  color: ${({ theme }) => theme.colors.input.text};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;
  width: 120px;
  min-width: 110px;
  flex-shrink: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

export const DailyLayoutGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 2.5fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
  margin-bottom: 24px;

  @media (max-width: 980px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const ColStack = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

export const MoreViewsHeading = styled.h3`
  margin: 32px 0 12px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

export const ChartsRow = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 26px;

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
    gap: 16px;
  }
`;

export const ChartCell = styled.div`
  min-width: 0;
`;

export const ChartCellHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
`;

export const ChartCellTitle = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

export const ChartCellMeta = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  white-space: nowrap;
`;

export const ArchivedSection = styled.section`
  margin-top: 40px;
  padding-top: 24px;
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

export const ArchivedHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
`;

export const ArchivedTitle = styled.h4`
  margin: 0;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

export const ArchivedActions = styled.div`
  display: flex;
  justify-content: flex-end;
  margin-bottom: 8px;
`;

export const Pagination = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  padding: 12px;
`;

export const PageButton = styled.button<{ $disabled?: boolean }>`
  padding: 8px 16px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 6px;
  background: ${({ theme }) => theme.colors.bg.secondary};
  color: ${({ theme, $disabled }) => $disabled ? theme.colors.text.tertiary : theme.colors.text.primary};
  cursor: ${({ $disabled }) => $disabled ? 'not-allowed' : 'pointer'};
  opacity: ${({ $disabled }) => $disabled ? 0.5 : 1};
  transition: all 0.2s ease;

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.bg.tertiary};
  }
`;

export const PageInfo = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

export const RecurringManageHeader = styled.div`
  display: flex;
  justify-content: flex-end;
  margin-bottom: 12px;
`;
