import styled, { css, keyframes } from 'styled-components';
import { ImeSafeInputBase } from '../../../components/ui';

export const pulse = keyframes`
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.02); }
`;

// ==================== Widget chrome ====================

export const WidgetContainer = styled.div<{ $minimized: boolean; $isRunning: boolean }>`
  position: fixed;
  bottom: 24px;
  right: 24px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: ${({ $minimized }) => ($minimized ? '50%' : '16px')};
  box-shadow: ${({ theme }) => theme.shadows.lg};
  transition: all 0.3s ease;
  z-index: 990;
  overflow: hidden;

  ${({ $minimized }) =>
    $minimized
      ? css`
          width: 64px;
          height: 64px;
          cursor: pointer;
        `
      : css`
          width: 280px;
          padding: 16px;
        `}

  ${({ $isRunning }) =>
    $isRunning &&
    css`
      border-color: #ef4444;
      animation: ${pulse} 2s ease-in-out infinite;
    `}
`;

export const MinimizedView = styled.div`
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  line-height: 1;
  padding-bottom: 14px;
  position: relative;
`;

export const MinimizedTimer = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 700;
  color: ${({ theme }) => theme.colors.text.primary};
  position: absolute;
  bottom: 8px;
  left: 50%;
  transform: translateX(-50%);
`;

export const MinimizedProgress = styled.svg`
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
`;

export const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
`;

export const Title = styled.h4`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
  display: flex;
  align-items: center;
  gap: 6px;
`;

export const MinimizeButton = styled.button`
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  color: ${({ theme }) => theme.colors.text.tertiary};
  cursor: pointer;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: ${({ theme }) => theme.typography.sizes.base};

  &:hover {
    background: ${({ theme }) => theme.colors.bg.tertiary};
    color: ${({ theme }) => theme.colors.text.primary};
  }
`;

// ==================== Timer + progress ====================

export const TimerDisplay = styled.div`
  text-align: center;
  margin-bottom: 16px;
`;

export const TimeText = styled.div<{ $isRunning: boolean }>`
  font-size: 3rem;
  font-weight: 700;
  font-family: 'SF Mono', 'Monaco', monospace;
  color: ${({ theme, $isRunning }) =>
    $isRunning ? '#ef4444' : theme.colors.text.primary};
  line-height: 1;
  margin-bottom: 8px;
`;

export const ProgressBar = styled.div`
  height: 6px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 3px;
  overflow: hidden;
`;

export const ProgressFill = styled.div.attrs<{ $progress: number; $isRunning: boolean }>(
  (props) => ({
    style: {
      width: `${props.$progress}%`,
    },
  })
) <{ $progress: number; $isRunning: boolean }>`
  height: 100%;
  background: ${({ $isRunning }) => ($isRunning ? '#ef4444' : '#8b5cf6')};
  border-radius: 3px;
  transition: width 0.3s ease;
`;

// ==================== Linked task strip ====================

export const LinkedTask = styled.div`
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 8px;
  margin-bottom: 12px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

export const TaskName = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
`;

export const ClearTaskButton = styled.button`
  background: none;
  border: none;
  color: ${({ theme }) => theme.colors.text.tertiary};
  cursor: pointer;
  padding: 2px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};

  &:hover {
    color: ${({ theme }) => theme.colors.status.danger.text};
  }
`;

// ==================== Controls ====================

export const ControlsRow = styled.div`
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 12px;
`;

export const ControlButton = styled.button<{ $variant?: 'primary' | 'danger' | 'secondary' }>`
  width: 44px;
  height: 44px;
  border: none;
  border-radius: 50%;
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.xl};
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;

  ${({ $variant, theme }) => {
    switch ($variant) {
      case 'primary':
        return css`
          background: ${theme.colors.accent.green};
          color: white;

          &:hover {
            background: ${theme.colors.accent.green}dd;
            transform: scale(1.05);
          }
        `;
      case 'danger':
        return css`
          background: #ef4444;
          color: white;

          &:hover {
            background: #dc2626;
            transform: scale(1.05);
          }
        `;
      default:
        return css`
          background: ${theme.colors.bg.tertiary};
          color: ${theme.colors.text.secondary};

          &:hover {
            background: ${theme.colors.bg.secondary};
            transform: scale(1.05);
          }
        `;
    }
  }}

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    transform: none;
  }
`;

export const StatsRow = styled.div`
  display: flex;
  justify-content: space-around;
  padding-top: 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

export const EarlyCompleteButton = styled.button`
  width: 100%;
  margin-top: 8px;
  padding: 8px 12px;
  border: 1px dashed ${({ theme }) => theme.colors.border.secondary};
  border-radius: 8px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  color: ${({ theme }) => theme.colors.text.secondary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover:not(:disabled) {
    border-color: ${({ theme }) => theme.colors.accent.purple};
    color: ${({ theme }) => theme.colors.text.primary};
    background: ${({ theme }) => theme.colors.bg.secondary};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

export const StatItem = styled.div`
  text-align: center;
`;

export const StatValue = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.lg};
  font-weight: 700;
  color: ${({ theme }) => theme.colors.text.primary};
`;

export const StatLabel = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

// ==================== Duration selector ====================

export const DurationSelector = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 4px;
  margin-bottom: 12px;
  flex-wrap: wrap;
`;

export const DurationButton = styled.button<{ $active: boolean }>`
  padding: 4px 10px;
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.accent.purple : theme.colors.border.secondary};
  border-radius: 12px;
  background: ${({ $active }) =>
    $active ? 'rgba(139, 92, 246, 0.1)' : 'transparent'};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.accent.purple : theme.colors.text.tertiary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

export const CustomDurationInput = styled(ImeSafeInputBase)`
  width: 48px;
  padding: 4px 6px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 12px;
  background: transparent;
  color: ${({ theme }) => theme.colors.text.primary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  text-align: center;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  /* Hide number input spinners */
  &::-webkit-outer-spin-button,
  &::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  -moz-appearance: textfield;
`;

// ==================== Overlay shell ====================

export const Overlay = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: ${({ theme }) => theme.colors.bg.modalOverlay};
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  backdrop-filter: blur(4px);
`;

export const CompletionCard = styled.div`
  background: ${({ theme }) => theme.colors.bg.modal};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 24px;
  padding: 32px;
  width: 90%;
  max-width: 400px;
  text-align: center;
  box-shadow: ${({ theme }) => theme.shadows.lg};
  animation: ${pulse} 0.5s ease-out;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
`;

export const CompletionImage = styled.img`
  width: 100%;
  max-width: 280px;
  border-radius: 16px;
  box-shadow: ${({ theme }) => theme.shadows.md};
  object-fit: cover;
`;

export const CompletionTitle = styled.h2`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes['3xl']};
  color: ${({ theme }) => theme.colors.text.primary};
  background: linear-gradient(135deg, ${({ theme }) => theme.colors.accent.green} 0%, ${({ theme }) => theme.colors.accent.blue} 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
`;

export const CompletionMessage = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-size: ${({ theme }) => theme.typography.sizes.base};
`;

export const TaskPickList = styled.div`
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

export const TaskPickButton = styled.button`
  width: 100%;
  padding: 10px 12px;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 10px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  color: ${({ theme }) => theme.colors.text.primary};
  text-align: left;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
    background: ${({ theme }) => theme.colors.bg.secondary};
  }
`;

export const ButtonGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  margin-top: 10px;
`;

export const ActionBtn = styled.button<{ $variant?: 'primary' | 'secondary' | 'outline' }>`
  padding: 12px 20px;
  border-radius: 12px;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  width: 100%;
  border: none;

  ${({ theme, $variant }) => {
    switch ($variant) {
      case 'primary':
        return css`
          background: ${theme.colors.button.success.bg};
          color: ${theme.colors.button.success.text};
          &:hover { filter: brightness(1.1); }
        `;
      case 'secondary':
        return css`
          background: ${theme.colors.button.info.bg};
          color: ${theme.colors.button.info.text};
          &:hover { filter: brightness(1.1); }
        `;
      default:
        return css`
          background: transparent;
          border: 2px solid ${theme.colors.border.primary};
          color: ${theme.colors.text.primary};
          &:hover { background: ${theme.colors.bg.tertiary}; }
        `;
    }
  }}
`;
