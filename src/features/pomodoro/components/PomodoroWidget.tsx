/**
 * PomodoroWidget Component
 * Floating timer widget with controls and task linking. Styled-components live
 * in ./PomodoroWidget.styles.ts; the focus-complete and break-end overlays are
 * extracted into sibling components.
 */

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';

import { usePomodoroStore, usePomodoroTime, usePomodoroProgress } from '../../../stores/pomodoro-store';
import { useGameStore } from '../../../stores/game-store';
import { selectTasks } from '../../../stores/selectors';
import type { CustomTask } from '../../../types/task';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { getQ1Tasks, playPomodoroNotificationSound } from './pomodoro-widget-utils';
import { PomodoroCompletionOverlay } from './PomodoroCompletionOverlay';
import { PomodoroBreakEndOverlay } from './PomodoroBreakEndOverlay';
import {
  ClearTaskButton,
  ControlButton,
  ControlsRow,
  CustomDurationInput,
  DurationButton,
  DurationSelector,
  EarlyCompleteButton,
  Header,
  LinkedTask,
  MinimizeButton,
  MinimizedProgress,
  MinimizedTimer,
  MinimizedView,
  ProgressBar,
  ProgressFill,
  StatItem,
  StatLabel,
  StatsRow,
  StatValue,
  TaskName,
  TimeText,
  TimerDisplay,
  Title,
  WidgetContainer,
} from './PomodoroWidget.styles';

interface PomodoroWidgetProps {
  tasks?: CustomTask[];
  onSelectTask?: (task: CustomTask) => void;
  onComplete?: (taskId: string | null) => void;
  minimized?: boolean;
  onToggleMinimize?: () => void;
}

export function PomodoroWidget({
  onComplete,
  onToggleMinimize,
}: PomodoroWidgetProps) {
  const { t } = useTranslation();
  const intervalRef = useRef<number | null>(null);
  const [isMinimized, setIsMinimized] = useState(true);
  const [showCompletionOverlay, setShowCompletionOverlay] = useState(false);
  const [showBreakEndOverlay, setShowBreakEndOverlay] = useState(false);
  const [sessionType, setSessionType] = useState<'focus' | 'break'>('focus');
  const [focusDurationMinutes, setFocusDurationMinutes] = useState(25);
  const hasCompletedRef = useRef(false);

  // Store state
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const linkedTaskId = usePomodoroStore((s) => s.linkedTaskId);
  const linkedTaskName = usePomodoroStore((s) => s.linkedTaskName);
  const completedToday = usePomodoroStore((s) => s.completedToday);
  const totalCompleted = usePomodoroStore((s) => s.totalCompleted);
  const totalTime = usePomodoroStore((s) => s.totalTime);

  // Store actions
  const start = usePomodoroStore((s) => s.start);
  const pause = usePomodoroStore((s) => s.pause);
  const reset = usePomodoroStore((s) => s.reset);
  const tick = usePomodoroStore((s) => s.tick);
  const setDuration = usePomodoroStore((s) => s.setDuration);
  const clearLinkedTask = usePomodoroStore((s) => s.clearLinkedTask);
  const setLinkedTask = usePomodoroStore((s) => s.setLinkedTask);
  const recoverState = usePomodoroStore((s) => s.recoverState);
  const complete = usePomodoroStore((s) => s.complete);

  // Game store for updating task pomodoroCount
  const customTasks = useGameStore(selectTasks);
  const updateTask = useGameStore((s) => s.updateTask);
  const startTask = useGameStore((s) => s.startTask);

  // Utility hooks
  const { formatted, timeLeft } = usePomodoroTime();
  const { progress } = usePomodoroProgress();

  // Current duration in minutes
  const currentDurationMinutes = Math.round(totalTime / 60);
  const q1Tasks = useMemo(() => getQ1Tasks(customTasks), [customTasks]);

  // Keep focus baseline duration in sync when user changes duration in focus mode.
  useEffect(() => {
    if (!isRunning && sessionType === 'focus' && currentDurationMinutes > 0) {
      setFocusDurationMinutes(currentDurationMinutes);
    }
  }, [currentDurationMinutes, isRunning, sessionType]);

  // Recover state on mount and when tab becomes visible
  useEffect(() => {
    recoverState();

    // Sync timer when tab becomes visible (handles browser throttling)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        recoverState();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [recoverState]);

  // Timer tick effect
  useEffect(() => {
    if (isRunning) {
      intervalRef.current = window.setInterval(() => {
        tick();
      }, 1000);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isRunning, tick]);

  const handlePomodoroComplete = useCallback((taskId: string | null) => {
    const linkedTask = taskId ? customTasks.find(t => t.id === taskId) : null;

    // Track invested pomodoro sessions on task (does not auto-complete task).
    if (linkedTask) {
      updateTask(taskId!, {
        pomodoroCount: (linkedTask.pomodoroCount || 0) + 1,
      });
    }

    onComplete?.(taskId);

    playPomodoroNotificationSound();

    if ('Notification' in window && Notification.permission === 'granted') {
      const notification = new Notification(t('pomodoro.notify.title'), {
        body: linkedTask
          ? t('pomodoro.notify.body_with_task', { task: linkedTask.name })
          : t('pomodoro.notify.body_no_task'),
        icon: '/logo-192.png',
        tag: 'pomodoro-complete',
      });
      setTimeout(() => notification.close(), 8000);
    }
  }, [customTasks, onComplete, t, updateTask]);

  // Trigger completion flow exactly once when timer reaches 00:00.
  useEffect(() => {
    if (timeLeft === 0 && !isRunning && !hasCompletedRef.current) {
      hasCompletedRef.current = true;

      if (sessionType === 'break') {
        setSessionType('focus');
        setDuration(focusDurationMinutes);
        setShowBreakEndOverlay(true);
        playPomodoroNotificationSound();
      } else {
        const taskId = linkedTaskId;
        complete();
        handlePomodoroComplete(taskId);
        setShowCompletionOverlay(true);
      }
      return;
    }

    if (timeLeft > 0) {
      hasCompletedRef.current = false;
    }
  }, [complete, focusDurationMinutes, handlePomodoroComplete, isRunning, linkedTaskId, sessionType, setDuration, timeLeft]);

  const handleToggleMinimize = () => {
    setIsMinimized(!isMinimized);
    onToggleMinimize?.();
  };

  const handleStart = () => {
    // Request notification permission on user interaction
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }

    // Auto-start the linked task if it's not already started
    if (linkedTaskId) {
      const task = customTasks.find(t => t.id === linkedTaskId);
      if (task && !task.startedAt) {
        startTask(linkedTaskId);
      }
    }
    start();
  };

  const handlePause = () => {
    pause();
  };

  const handleReset = () => {
    reset();
  };

  const handleSetDuration = (minutes: number) => {
    if (!isRunning) {
      setDuration(minutes);
    }
  };

  const handleFinishSession = (action: 'continue' | 'break' | 'done') => {
    setShowCompletionOverlay(false);

    if (action === 'continue') {
      setSessionType('focus');
      start();
    } else if (action === 'break') {
      setFocusDurationMinutes(currentDurationMinutes);
      setSessionType('break');
      setDuration(5);
      start();
    } else {
      setSessionType('focus');
    }
  };

  const handleEarlyComplete = () => {
    if (!isRunning) return;

    if (sessionType === 'break') {
      pause();
      setSessionType('focus');
      setDuration(focusDurationMinutes);
      setShowBreakEndOverlay(true);
      return;
    }

    const taskId = linkedTaskId;
    complete();
    handlePomodoroComplete(taskId);
    setShowCompletionOverlay(true);
  };

  const handleSelectQ1Task = (taskId: string, taskName: string) => {
    setLinkedTask(taskId, taskName);
    const selected = customTasks.find(t => t.id === taskId);
    if (selected && !selected.startedAt) {
      startTask(taskId);
    }
    setSessionType('focus');
    setDuration(focusDurationMinutes);
    setShowBreakEndOverlay(false);
    start(taskId, taskName);
  };

  const handleContinueAfterBreak = () => {
    setSessionType('focus');
    setDuration(focusDurationMinutes);
    setShowBreakEndOverlay(false);
    start();
  };

  return (
    <>
      {showCompletionOverlay && (
        <PomodoroCompletionOverlay
          onContinue={() => handleFinishSession('continue')}
          onBreak={() => handleFinishSession('break')}
          onDone={() => handleFinishSession('done')}
        />
      )}
      {showBreakEndOverlay && (
        <PomodoroBreakEndOverlay
          tasks={q1Tasks}
          onSelectTask={handleSelectQ1Task}
          onContinue={handleContinueAfterBreak}
        />
      )}

      {isMinimized ? (
        <WidgetContainer
          $minimized={true}
          $isRunning={isRunning}
          onClick={handleToggleMinimize}
        >
          <MinimizedView>
            <MinimizedProgress viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r="28"
                fill="none"
                stroke={isRunning ? '#ef4444' : '#8b5cf6'}
                strokeWidth="4"
                strokeDasharray={`${progress * 1.76} 176`}
                opacity="0.3"
              />
              <circle
                cx="32"
                cy="32"
                r="28"
                fill="none"
                stroke={isRunning ? '#ef4444' : '#8b5cf6'}
                strokeWidth="4"
                strokeDasharray={`${progress * 1.76} 176`}
              />
            </MinimizedProgress>
            🍅
            <MinimizedTimer>{formatted}</MinimizedTimer>
          </MinimizedView>
        </WidgetContainer>
      ) : (
        <WidgetContainer $minimized={false} $isRunning={isRunning}>
          <Header>
            <Title>
              {t('pomodoro.widget.title')}
            </Title>
            <MinimizeButton onClick={handleToggleMinimize}>
              ─
            </MinimizeButton>
          </Header>

          <TimerDisplay>
            <TimeText $isRunning={isRunning}>{formatted}</TimeText>
            <ProgressBar>
              <ProgressFill $progress={progress} $isRunning={isRunning} />
            </ProgressBar>
          </TimerDisplay>

          {linkedTaskName && (
            <LinkedTask>
              <TaskName>🎯 {linkedTaskName}</TaskName>
              <ClearTaskButton onClick={clearLinkedTask} disabled={isRunning}>
                ✕
              </ClearTaskButton>
            </LinkedTask>
          )}

          <DurationSelector>
            {[15, 20, 25, 45].map((mins) => (
              <DurationButton
                key={mins}
                $active={currentDurationMinutes === mins}
                onClick={() => handleSetDuration(mins)}
                disabled={isRunning}
              >
                {t('pomodoro.widget.minutes_short', { mins })}
              </DurationButton>
            ))}
            <CustomDurationInput
              type="number"
              id="custom-duration"
              name="customDuration"
              aria-label={t('pomodoro.widget.custom_duration_aria')}
              min={1}
              max={120}
              placeholder={t('pomodoro.widget.custom_placeholder')}
              value={![15, 20, 25, 45].includes(currentDurationMinutes) ? currentDurationMinutes : ''}
              onChange={(e) => {
                const value = parseInt(e.target.value);
                if (value >= 1 && value <= 120) {
                  handleSetDuration(value);
                }
              }}
              disabled={isRunning}
              title={t('pomodoro.widget.custom_title')}
            />
          </DurationSelector>

          <ControlsRow>
            <ControlButton onClick={handleReset} disabled={isRunning}>
              🔄
            </ControlButton>
            {isRunning ? (
              <ControlButton $variant="danger" onClick={handlePause}>
                ⏸️
              </ControlButton>
            ) : (
              <ControlButton $variant="primary" onClick={handleStart}>
                ▶️
              </ControlButton>
            )}
            <ControlButton
              onClick={handleEarlyComplete}
              disabled={!isRunning}
            >
              ⏭️
            </ControlButton>
          </ControlsRow>

          <EarlyCompleteButton onClick={handleEarlyComplete} disabled={!isRunning}>
            {t('pomodoro.early_complete')}
          </EarlyCompleteButton>

          <StatsRow>
            <StatItem>
              <StatValue>{completedToday}</StatValue>
              <StatLabel>{t('pomodoro.widget.stat_today')}</StatLabel>
            </StatItem>
            <StatItem>
              <StatValue>{totalCompleted}</StatValue>
              <StatLabel>{t('pomodoro.widget.stat_total')}</StatLabel>
            </StatItem>
            <StatItem>
              <StatValue>{Math.round(completedToday * currentDurationMinutes)}</StatValue>
              <StatLabel>{t('pomodoro.widget.stat_minutes')}</StatLabel>
            </StatItem>
          </StatsRow>
        </WidgetContainer>
      )}
    </>
  );
}

export default PomodoroWidget;
