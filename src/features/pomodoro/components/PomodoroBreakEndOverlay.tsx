import { useTranslation } from '../../../lib/i18n/useTranslation';
import type { CustomTask } from '../../../types/task';
import {
  ActionBtn,
  ButtonGroup,
  CompletionCard,
  CompletionMessage,
  CompletionTitle,
  Overlay,
  TaskPickButton,
  TaskPickList,
} from './PomodoroWidget.styles';

interface PomodoroBreakEndOverlayProps {
  tasks: CustomTask[];
  onSelectTask: (taskId: string, taskName: string) => void;
  onContinue: () => void;
}

export function PomodoroBreakEndOverlay({
  tasks,
  onSelectTask,
  onContinue,
}: PomodoroBreakEndOverlayProps) {
  const { t } = useTranslation();
  return (
    <Overlay>
      <CompletionCard>
        <CompletionTitle>{t('pomodoro.break_end.title')}</CompletionTitle>
        <CompletionMessage>{t('pomodoro.break_end.message')}</CompletionMessage>
        <TaskPickList>
          {tasks.map((task) => (
            <TaskPickButton key={task.id} onClick={() => onSelectTask(task.id, task.name)}>
              {task.name}
            </TaskPickButton>
          ))}
        </TaskPickList>
        {tasks.length === 0 && (
          <CompletionMessage>{t('pomodoro.break_end.empty')}</CompletionMessage>
        )}
        <ButtonGroup>
          <ActionBtn $variant="outline" onClick={onContinue}>
            {t('pomodoro.break_end.continue')}
          </ActionBtn>
        </ButtonGroup>
      </CompletionCard>
    </Overlay>
  );
}
