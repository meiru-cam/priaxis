import { useEffect } from 'react';
import styled from 'styled-components';
import {
  usePomodoroStore,
  usePomodoroTime,
  usePomodoroProgress,
} from '../../../stores/pomodoro-store';

const Card = styled.div`
  background: linear-gradient(
    135deg,
    rgba(108, 113, 196, 0.12) 0%,
    rgba(211, 54, 130, 0.10) 100%
  );
  border: 1px solid rgba(108, 113, 196, 0.4);
  border-radius: 12px;
  padding: 18px;
  text-align: center;
  margin-bottom: 18px;
`;

const Title = styled.h4`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Desc = styled.p`
  margin: 4px 0 12px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.secondary};
  min-height: 1.1em;
`;

const Ring = styled.div<{ $progress: number; $running: boolean }>`
  width: 130px;
  height: 130px;
  margin: 4px auto 8px;
  border-radius: 50%;
  background: conic-gradient(
    ${({ theme }) => theme.colors.accent.purple} 0% ${({ $progress }) => $progress}%,
    rgba(108, 113, 196, 0.15) ${({ $progress }) => $progress}% 100%
  );
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: ${({ $running }) => ($running ? 1 : 0.85)};
  transition: opacity 0.2s ease;
`;

const Inner = styled.div`
  width: 108px;
  height: 108px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.bg.card};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

const Time = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  font-weight: 700;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const TimeLabel = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-top: 4px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

const Actions = styled.div`
  display: flex;
  gap: 6px;
  justify-content: center;
  margin-top: 6px;
`;

const Btn = styled.button<{ $cta?: boolean }>`
  padding: 8px 14px;
  border-radius: 8px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;

  ${({ $cta, theme }) =>
    $cta
      ? `
        border: none;
        background: linear-gradient(135deg, ${theme.colors.accent.blue || theme.colors.accent.primary} 0%, ${theme.colors.accent.secondary} 100%);
        color: #fdf6e3;

        &:hover {
          transform: translateY(-1px);
        }
      `
      : `
        background: transparent;
        color: ${theme.colors.text.secondary};
        border: 1px solid ${theme.colors.border.primary};

        &:hover {
          background: ${theme.colors.bg.tertiary};
        }
      `}
`;

export function PomodoroInlineCard() {
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const linkedTaskName = usePomodoroStore((s) => s.linkedTaskName);
  const completedToday = usePomodoroStore((s) => s.completedToday);
  const start = usePomodoroStore((s) => s.start);
  const pause = usePomodoroStore((s) => s.pause);
  const reset = usePomodoroStore((s) => s.reset);
  const complete = usePomodoroStore((s) => s.complete);
  const tick = usePomodoroStore((s) => s.tick);
  const recoverState = usePomodoroStore((s) => s.recoverState);

  const { formatted } = usePomodoroTime();
  const { progress } = usePomodoroProgress();

  useEffect(() => {
    recoverState();
  }, [recoverState]);

  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => tick(), 1000);
    return () => clearInterval(id);
  }, [isRunning, tick]);

  const handleAction = () => {
    if (isRunning) {
      pause();
    } else {
      start();
    }
  };

  return (
    <Card>
      <Title>🍅 Focus Session</Title>
      <Desc>
        {linkedTaskName ? `Quest: ${linkedTaskName}` : 'No task linked yet'}
      </Desc>
      <Ring $progress={progress} $running={isRunning}>
        <Inner>
          <Time>{formatted}</Time>
          <TimeLabel>
            {isRunning ? 'Working' : completedToday > 0 ? `${completedToday} today` : 'Ready'}
          </TimeLabel>
        </Inner>
      </Ring>
      <Actions>
        <Btn onClick={reset}>Reset</Btn>
        <Btn onClick={handleAction}>{isRunning ? '⏸ Pause' : '▶ Start'}</Btn>
        {isRunning && (
          <Btn $cta onClick={complete}>
            ✓ Finish Early
          </Btn>
        )}
      </Actions>
    </Card>
  );
}

export default PomodoroInlineCard;
