/**
 * TaskList Component
 * Displays tasks in a vertical list format
 */

import styled from 'styled-components';
import type { CustomTask } from '../../../types/task';
import { TaskItem } from './TaskItem';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { getTaskQuadrant } from '../../../lib/task-quadrant';

interface TaskListProps {
  tasks: CustomTask[];
  onComplete: (id: string) => void;
  onEdit: (task: CustomTask) => void;
  onDelete: (id: string) => void;
  onArchive: (id: string) => void;
  onPin?: (id: string) => void;
  onStart?: (id: string) => void;
  onStartPomodoro?: (task: CustomTask) => void;
  onConvertToQuest?: (id: string) => void;
  onQuickUpdate?: (id: string, updates: Partial<CustomTask>) => void;
  onDoDComplete?: (task: CustomTask) => void;
  emptyMessage?: string;
  showCompleted?: boolean;
}

const ListContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 800px;
  overflow-y: auto;

  &::-webkit-scrollbar { width: 6px; }
  &::-webkit-scrollbar-track { background: rgba(0, 0, 0, 0.1); border-radius: 3px; }
  &::-webkit-scrollbar-thumb { background: rgba(0, 0, 0, 0.2); border-radius: 3px; }
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 40px 20px;
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-style: italic;
`;

const SectionTitle = styled.h4`
  margin: 20px 0 12px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.secondary};
  display: flex;
  align-items: center;
  gap: 8px;

  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: ${({ theme }) => theme.colors.border.primary};
  }
`;

const TaskCount = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: normal;
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-left: 8px;
`;

export function TaskList({
  tasks,
  onComplete,
  onEdit,
  onDelete,
  onArchive,
  onPin,
  onStart,
  onStartPomodoro,
  onConvertToQuest,
  onQuickUpdate,
  onDoDComplete,
  emptyMessage,
  showCompleted = true,
}: TaskListProps) {
  const { t } = useTranslation();
  const resolvedEmptyMessage = emptyMessage ?? t('daily.no_tasks');
  // Separate completed and pending tasks
  const pendingTasks = tasks.filter((t) => !t.completed);
  const completedTasks = tasks.filter((t) => t.completed);

  // Sort pending tasks by Eisenhower quadrant (Q1 → Q4), pin as tiebreaker
  // within a quadrant, then deadline ascending, then creation time descending.
  const sortedPendingTasks = [...pendingTasks].sort((a, b) => {
    const qA = getTaskQuadrant(a);
    const qB = getTaskQuadrant(b);
    if (qA !== qB) return qA - qB;

    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;

    if (a.deadline && b.deadline) {
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    }
    if (a.deadline) return -1;
    if (b.deadline) return 1;

    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  if (tasks.length === 0) {
    return <EmptyState>{resolvedEmptyMessage}</EmptyState>;
  }

  return (
    <ListContainer>
      {sortedPendingTasks.map((task) => (
        <TaskItem
          key={task.id}
          task={task}
          onComplete={onComplete}
          onEdit={onEdit}
          onDelete={onDelete}
          onArchive={onArchive}
          onPin={onPin}
          onStart={onStart}
          onStartPomodoro={onStartPomodoro}
          onConvertToQuest={onConvertToQuest}
          onQuickUpdate={onQuickUpdate}
          onDoDComplete={onDoDComplete}
          showQuadrant
        />
      ))}

      {showCompleted && completedTasks.length > 0 && (
        <>
          <SectionTitle>
            {t('weekly.legend_completed')}
            <TaskCount>({completedTasks.length})</TaskCount>
          </SectionTitle>
          {completedTasks.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              onComplete={onComplete}
              onEdit={onEdit}
              onDelete={onDelete}
              onArchive={onArchive}
              onQuickUpdate={onQuickUpdate}
              onDoDComplete={onDoDComplete}
              compact
            />
          ))}
        </>
      )}
    </ListContainer>
  );
}

export default TaskList;
