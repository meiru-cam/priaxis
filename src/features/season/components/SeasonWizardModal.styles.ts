import styled from 'styled-components';
import {
  FormRow,
  FormTextarea as Textarea,
  FormButton as Button,
} from '../../../components/form';

export const WizardContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

export const StepIndicator = styled.div`
  display: flex;
  justify-content: center;
  gap: 6px;
  margin-bottom: 0;
`;

export const StepDot = styled.button<{ $active: boolean; $completed: boolean }>`
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid ${({ theme, $active, $completed }) =>
    $active
      ? theme.colors.accent.purple
      : $completed
        ? '#10b981'
        : theme.colors.border.secondary};
  background: ${({ $active, $completed }) =>
    $active
      ? 'rgba(139, 92, 246, 0.1)'
      : $completed
        ? '#10b981'
        : 'transparent'};
  color: ${({ theme, $active, $completed }) =>
    $completed
      ? 'white'
      : $active
        ? theme.colors.accent.purple
        : theme.colors.text.tertiary};
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 600;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

export const StepConnector = styled.div<{ $completed: boolean }>`
  width: 28px;
  height: 2px;
  background: ${({ $completed }) =>
    $completed ? '#10b981' : '#e5e7eb'};
  align-self: center;
`;

export const StepTitle = styled.h3`
  margin: 0 0 2px;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
  text-align: center;
`;

export const StepDescription = styled.p`
  margin: 0 0 12px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  text-align: center;
`;

export const Form = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

export const StepIntro = styled.div`
  text-align: center;
`;

export const SmartGroup = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 10px;

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`;

export const SmartFullRow = styled.div`
  grid-column: 1 / -1;
`;

export const CompactTextarea = styled(Textarea)`
  min-height: 52px;
`;

export const SmartRow = styled(FormRow)`
  @media (max-width: 960px) {
    grid-template-columns: 1fr;
  }
`;

export const DateRangeRow = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
`;

export const DateDivider = styled.span`
  align-self: center;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

export const CategorySelector = styled.div`
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 8px;

  @media (max-width: 480px) {
    grid-template-columns: repeat(3, 1fr);
  }
`;

export const CategoryButton = styled.button<{ $active: boolean; $color: string }>`
  padding: 12px 8px;
  border: 2px solid ${({ $active, $color }) =>
    $active ? $color : 'transparent'};
  border-radius: 8px;
  background: ${({ $active, $color }) =>
    $active ? `${$color}20` : 'transparent'};
  color: ${({ theme }) => theme.colors.text.primary};
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  text-align: center;
  transition: all 0.2s ease;

  &:hover {
    background: ${({ $color }) => `${$color}10`};
    border-color: ${({ $color }) => $color};
  }
`;

export const CategoryIcon = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  margin-bottom: 4px;
`;

export const PreviewCard = styled.div`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 12px;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

export const PreviewTitle = styled.h4`
  margin: 0 0 8px;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  color: ${({ theme }) => theme.colors.text.primary};
`;

export const PreviewMeta = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-bottom: 12px;
`;

export const ButtonRow = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: 8px;
`;

export const ActionBar = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

export const DangerButton = styled(Button)`
  color: ${({ theme }) => theme.colors.status.danger.text};
`;
