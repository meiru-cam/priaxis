/**
 * MatrixView Component — Standard Eisenhower Matrix (importance × urgency)
 *
 * Q2: Important & Not Urgent (top-left) - Schedule
 * Q1: Important & Urgent (top-right) - Do immediately
 * Q4: Not Important & Not Urgent (bottom-left) - Eliminate
 * Q3: Not Important & Urgent (bottom-right) - Delegate
 */

import styled from 'styled-components';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import type { CustomTask } from '../../../types/task';
import { TaskItem } from './TaskItem';

export interface MatrixViewProps {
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
}

type Quadrant = 'Q1' | 'Q2' | 'Q3' | 'Q4';

interface QuadrantConfig {
  id: Quadrant;
  title: string;
  subtitle: string;
  icon: string;
  color: string;
  bgColor: string;
}

// A task is urgent when its deadline is on or before tomorrow (including overdue).
function isUrgent(deadline?: string): boolean {
  if (!deadline) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // Parse YYYY-MM-DD as a local date so the day boundary matches the user's
  // timezone (new Date('2026-05-25') would parse as UTC midnight and shift the
  // calendar day in non-UTC zones).
  const [year, month, day] = deadline.split('-').map(Number);
  if (!year || !month || !day) return false;
  const d = new Date(year, month - 1, day);
  d.setHours(0, 0, 0, 0);
  return Math.ceil((d.getTime() - today.getTime()) / 86_400_000) <= 1;
}

function getTaskQuadrant(task: CustomTask): Quadrant {
  const urgent = isUrgent(task.deadline);
  if (task.important && urgent) return 'Q1';
  if (task.important && !urgent) return 'Q2';
  if (!task.important && urgent) return 'Q3';
  return 'Q4';
}

const MatrixContainer = styled.div`
  display: grid;
  /* minmax(0, 1fr) prevents a wide child (expanded task card) from growing
     its column past its 1/2 share — bare \`1fr\` is \`minmax(auto, 1fr)\` which
     lets content's min-content width pull the column wider. */
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  grid-auto-rows: 400px;
  gap: 10px;
`;

const QuadrantBox = styled.div<{ $color: string; $bgColor: string }>`
  background: ${({ $bgColor }) => $bgColor};
  border: 2px solid ${({ $color }) => $color};
  border-radius: 12px;
  padding: 20px;
  display: flex;
  flex-direction: column;
`;

const QuadrantHeader = styled.div<{ $color: string }>`
  font-weight: 600;
  color: ${({ $color }) => $color};
  margin-bottom: 15px;
  font-size: ${({ theme }) => theme.typography.sizes.lg};
`;

const QuadrantSubtitle = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  opacity: 0.8;
  font-weight: normal;
  display: block;
  margin-top: 4px;
`;

const TaskCount = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: normal;
  opacity: 0.7;
  margin-left: 8px;
`;

const QuadrantContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
  overflow-y: auto;
  max-height: 400px;

  /* Custom scrollbar */
  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: rgba(0, 0, 0, 0.1);
    border-radius: 3px;
  }

  &::-webkit-scrollbar-thumb {
    background: rgba(0, 0, 0, 0.2);
    border-radius: 3px;
  }
`;

const EmptyQuadrant = styled.div`
  text-align: center;
  padding: 30px 20px;
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-style: italic;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
`;

const MatrixHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 15px;
`;

const MatrixTitle = styled.h4`
  margin: 0;
  color: ${({ theme }) => theme.colors.accent.purple};
  display: flex;
  align-items: center;
  gap: 8px;
`;

const TooltipIcon = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: help;
  opacity: 0.7;

  &:hover {
    opacity: 1;
  }
`;


export function MatrixView({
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
}: MatrixViewProps) {
  const { t } = useTranslation();

  const quadrantConfigs: QuadrantConfig[] = [
    {
      id: 'Q2',
      title: t('daily.matrix_q2_title'),
      subtitle: t('daily.matrix_q2_subtitle'),
      icon: '📅',
      color: '#3b82f6',
      bgColor: 'rgba(59, 130, 246, 0.1)',
    },
    {
      id: 'Q1',
      title: t('daily.matrix_q1_title'),
      subtitle: t('daily.matrix_q1_subtitle'),
      icon: '⚠️',
      color: '#ef4444',
      bgColor: 'rgba(239, 68, 68, 0.1)',
    },
    {
      id: 'Q4',
      title: t('daily.matrix_q4_title'),
      subtitle: t('daily.matrix_q4_subtitle'),
      icon: '💤',
      color: '#9ca3af',
      bgColor: 'rgba(156, 163, 175, 0.1)',
    },
    {
      id: 'Q3',
      title: t('daily.matrix_q3_title'),
      subtitle: t('daily.matrix_q3_subtitle'),
      icon: '⏰',
      color: '#f59e0b',
      bgColor: 'rgba(251, 191, 36, 0.1)',
    },
  ];

  // Filter out completed tasks and categorize by quadrant
  const pendingTasks = tasks.filter((t) => !t.completed);

  const tasksByQuadrant: Record<Quadrant, CustomTask[]> = {
    Q1: [],
    Q2: [],
    Q3: [],
    Q4: [],
  };

  pendingTasks.forEach((task) => {
    tasksByQuadrant[getTaskQuadrant(task)].push(task);
  });

  // Sort within each quadrant: pinned first, then by deadline (earliest first).
  Object.keys(tasksByQuadrant).forEach((q) => {
    tasksByQuadrant[q as Quadrant].sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;

      if (a.deadline && b.deadline) {
        return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      }
      if (a.deadline) return -1;
      if (b.deadline) return 1;
      return 0;
    });
  });

  return (
    <div>
      <MatrixHeader>
        <MatrixTitle>
          📊 {t('daily.matrix_title')}
          <TooltipIcon title={t('daily.matrix_tooltip')}>
            ❓
          </TooltipIcon>
        </MatrixTitle>
      </MatrixHeader>

      <MatrixContainer>
        {quadrantConfigs.map((config) => (
          <QuadrantBox key={config.id} $color={config.color} $bgColor={config.bgColor}>
            <QuadrantHeader $color={config.color}>
              {config.icon} {config.title}
              <TaskCount>({tasksByQuadrant[config.id].length})</TaskCount>
              <QuadrantSubtitle>{config.subtitle}</QuadrantSubtitle>
            </QuadrantHeader>

            <QuadrantContent>
              {tasksByQuadrant[config.id].length === 0 ? (
                <EmptyQuadrant>{t('daily.matrix_empty')}</EmptyQuadrant>
              ) : (
                tasksByQuadrant[config.id].map((task) => (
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
                    compact
                  />
                ))
              )}
            </QuadrantContent>
          </QuadrantBox>
        ))}
      </MatrixContainer>
    </div>
  );
}

export default MatrixView;
