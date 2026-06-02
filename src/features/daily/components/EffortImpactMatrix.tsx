/**
 * EffortImpactMatrix Component
 * Alternative matrix view: Impact (important) × Effort (quick/deep)
 *
 * Layout:
 * Quick + Important (Do First)     | Deep + Important (Focus Time)
 * Quick + Not Important (Filler)   | Deep + Not Important (Reconsider)
 */

import styled from 'styled-components';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import type { CustomTask } from '../../../types/task';
import { TaskItem } from './TaskItem';
import type { MatrixViewProps } from './MatrixView';

type Cell = 'quickHigh' | 'deepHigh' | 'quickLow' | 'deepLow';

function classifyTask(task: CustomTask): Cell {
  const quick = task.effort === 'quick';
  if (task.important && quick) return 'quickHigh';
  if (task.important && !quick) return 'deepHigh';
  if (!task.important && quick) return 'quickLow';
  return 'deepLow';
}

const Grid = styled.div`
  display: grid;
  /* See MatrixView: minmax(0, 1fr) keeps columns at their 1/2 share when
     an expanded task card's content is wider than the column. */
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  grid-auto-rows: 400px;
  gap: 10px;
`;

const CellBox = styled.div<{ $color: string; $bgColor: string }>`
  background: ${({ $bgColor }) => $bgColor};
  border: 2px solid ${({ $color }) => $color};
  border-radius: 12px;
  padding: 20px;
  display: flex;
  flex-direction: column;
`;

const CellHeader = styled.div<{ $color: string }>`
  font-weight: 600;
  color: ${({ $color }) => $color};
  margin-bottom: 15px;
  font-size: ${({ theme }) => theme.typography.sizes.lg};
`;

const CellSubtitle = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  opacity: 0.8;
  font-weight: normal;
  display: block;
  margin-top: 4px;
`;

const Count = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: normal;
  opacity: 0.7;
  margin-left: 8px;
`;

const CellContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
  overflow-y: auto;
  max-height: 400px;

  &::-webkit-scrollbar { width: 6px; }
  &::-webkit-scrollbar-track { background: rgba(0,0,0,0.1); border-radius: 3px; }
  &::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.2); border-radius: 3px; }
`;

const Empty = styled.div`
  text-align: center;
  padding: 30px 20px;
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-style: italic;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 15px;
`;

const Title = styled.h4`
  margin: 0;
  color: ${({ theme }) => theme.colors.accent.purple};
  display: flex;
  align-items: center;
  gap: 8px;
`;

export function EffortImpactMatrix({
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

  const cells: { id: Cell; title: string; subtitle: string; icon: string; color: string; bgColor: string }[] = [
    { id: 'quickHigh', title: t('daily.ei_quick_high_title'), subtitle: t('daily.ei_quick_high_subtitle'), icon: '⚡', color: '#10b981', bgColor: 'rgba(16, 185, 129, 0.1)' },
    { id: 'deepHigh', title: t('daily.ei_deep_high_title'), subtitle: t('daily.ei_deep_high_subtitle'), icon: '🎯', color: '#3b82f6', bgColor: 'rgba(59, 130, 246, 0.1)' },
    { id: 'quickLow', title: t('daily.ei_quick_low_title'), subtitle: t('daily.ei_quick_low_subtitle'), icon: '🧹', color: '#f59e0b', bgColor: 'rgba(251, 191, 36, 0.1)' },
    { id: 'deepLow', title: t('daily.ei_deep_low_title'), subtitle: t('daily.ei_deep_low_subtitle'), icon: '💤', color: '#9ca3af', bgColor: 'rgba(156, 163, 175, 0.1)' },
  ];

  const pending = tasks.filter(t => !t.completed);
  const grouped: Record<Cell, CustomTask[]> = { quickHigh: [], deepHigh: [], quickLow: [], deepLow: [] };
  pending.forEach(task => grouped[classifyTask(task)].push(task));

  // Sort: pinned first, then deadline
  Object.values(grouped).forEach(list =>
    list.sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      if (a.deadline && b.deadline) return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      if (a.deadline) return -1;
      if (b.deadline) return 1;
      return 0;
    })
  );

  const taskItemProps = { onComplete, onEdit, onDelete, onArchive, onPin, onStart, onStartPomodoro, onConvertToQuest, onQuickUpdate, onDoDComplete };

  return (
    <div>
      <Header>
        <Title>🧮 {t('daily.ei_title')}</Title>
      </Header>

      <Grid>
        {cells.map(cell => (
          <CellBox key={cell.id} $color={cell.color} $bgColor={cell.bgColor}>
            <CellHeader $color={cell.color}>
              {cell.icon} {cell.title}
              <Count>({grouped[cell.id].length})</Count>
              <CellSubtitle>{cell.subtitle}</CellSubtitle>
            </CellHeader>
            <CellContent>
              {grouped[cell.id].length === 0 ? (
                <Empty>{t('daily.matrix_empty')}</Empty>
              ) : (
                grouped[cell.id].map(task => (
                  <TaskItem key={task.id} task={task} {...taskItemProps} compact />
                ))
              )}
            </CellContent>
          </CellBox>
        ))}
      </Grid>
    </div>
  );
}
