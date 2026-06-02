/**
 * DailyPage Component
 * Main page for daily task management
 */

import { useState, useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from '../../lib/i18n/useTranslation';
import { useGameStore, useUIStore } from '../../stores';
import { selectTasks, selectArchivedTasks, selectQuests, selectActiveSeasons, selectHabits } from '../../stores/selectors';
import { usePomodoroStore } from '../../stores/pomodoro-store';
import { Button, ConfirmModal, Modal } from '../../components/ui';
import { DatePicker } from '../../components/ui/DatePicker';
import { DoDCompletionModal } from '../../components/DoDCompletionModal';
import { TaskList } from './components/TaskList';
import { ArchivedTaskList } from './components/ArchivedTaskList';
import { LockedTaskList, type LockedTaskMeta } from './components/LockedTaskList';
import { MatrixView } from './components/MatrixView';
import { EffortImpactMatrix } from './components/EffortImpactMatrix';
import { TaskFormModal } from './components/TaskFormModal';
import { TaskReviewModal } from './components/TaskReviewModal';
import { DailySuccessModal } from './components/DailySuccessModal';
import { AutoDraftStatus } from './components/AutoDraftStatus';
import { TimeAllocationChart } from './components/TimeAllocationChart';
import { ActivityWatchUsageChart } from './components/ActivityWatchUsageChart';
import { HabitFormModal } from '../recurring/components/HabitFormModal';
import { HabitList } from '../recurring/components/HabitList';
import { DailyStatsRow } from './components/DailyStatsRow';
import { TasksTodayPanel } from './components/TasksTodayPanel';
import { PomodoroInlineCard } from './components/PomodoroInlineCard';
import { HabitsPanel } from './components/HabitsPanel';
import { RewardsListPanel } from './components/RewardsListPanel';
import { AccordionSection } from './components/MoreViewsAccordion';
import type { CustomTask, TaskType } from '../../types/task';
import { useTaskModals } from './hooks/useTaskModals';
import { useHabitModals } from './hooks/useHabitModals';
import {
  getEffectiveQuestStatus,
  getEffectiveSeasonStatus,
} from '../../lib/hierarchy-status';
import { getPausedQuestIds, isDailyEligibleTask } from './daily-task-filters';
import { toDateKey } from '../../stores/helpers/date-utils';
import {
  ArchivedActions,
  ArchivedHeader,
  ArchivedSection,
  ArchivedTitle,
  ChartCell,
  ChartCellHeader,
  ChartCellMeta,
  ChartCellTitle,
  ChartsRow,
  ColStack,
  DailyLayoutGrid,
  HeaderActions,
  MoreViewsHeading,
  PageButton,
  PageContainer,
  PageHeader,
  PageInfo,
  PageTitle,
  Pagination,
  QuickAddForm,
  QuickInput,
  QuickSelect,
  RecurringManageHeader,
  ViewButton,
  ViewToggle,
  VisuallyHiddenLabel,
} from './DailyPage.styles';

export function DailyPage() {
  // Store state
  const customTasks = useGameStore(selectTasks);
  const archivedTasks = useGameStore(selectArchivedTasks);
  const mainQuests = useGameStore(selectQuests);
  const activeSeasons = useGameStore(selectActiveSeasons);
  const habits = useGameStore(selectHabits);

  // Store actions
  const addTask = useGameStore((s) => s.addTask);
  const updateTask = useGameStore((s) => s.updateTask);
  const startTask = useGameStore((s) => s.startTask);
  const deleteTask = useGameStore((s) => s.deleteTask);
  const completeTask = useGameStore((s) => s.completeTask);
  const archiveTask = useGameStore((s) => s.archiveTask);
  const unarchiveTask = useGameStore((s) => s.unarchiveTask);
  const clearArchivedTasks = useGameStore((s) => s.clearArchivedTasks);
  const convertTaskToQuest = useGameStore((s) => s.convertTaskToQuest);
  const refreshTaskImportance = useGameStore((s) => s.refreshTaskImportance);
  const addHabit = useGameStore((s) => s.addHabit);
  const updateHabit = useGameStore((s) => s.updateHabit);
  const deleteHabit = useGameStore((s) => s.deleteHabit);
  const archiveHabit = useGameStore((s) => s.archiveHabit);
  const unarchiveHabit = useGameStore((s) => s.unarchiveHabit);
  const reorderHabits = useGameStore((s) => s.reorderHabits);
  const checkInHabit = useGameStore((s) => s.checkInHabit);

  // Safety net: Auto-archive any tasks that are completed but still in active list
  useEffect(() => {
    const completedIds = customTasks.filter(t => t.completed).map(t => t.id);
    if (completedIds.length === 0) return;
    const idsToArchive = [...completedIds];
    queueMicrotask(() => {
      idsToArchive.forEach(id => archiveTask(id));
    });
  }, [customTasks, archiveTask]);

  // Pomodoro store actions
  const setLinkedTask = usePomodoroStore((s) => s.setLinkedTask);
  const startPomodoro = usePomodoroStore((s) => s.start);

  // Quick-add form + view state
  const viewMode = useUIStore((s) => s.taskViewMode);
  const setViewMode = useUIStore((s) => s.setTaskViewMode);
  const [quickTaskName, setQuickTaskName] = useState('');
  const [quickTaskType, setQuickTaskType] = useState<TaskType>('tax');
  const [quickTaskDate, setQuickTaskDate] = useState(() => toDateKey(new Date()));
  const [quickTaskQuestId, setQuickTaskQuestId] = useState('');
  const [quickTaskSeasonId, setQuickTaskSeasonId] = useState('');
  const [manualTrackedMinutes, setManualTrackedMinutes] = useState(0);
  const [awTrackedMinutes, setAwTrackedMinutes] = useState(0);

  // Daily Success modal state (single one-off, kept inline)
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);

  // Pagination for archived tasks
  const [archivedPage, setArchivedPage] = useState(1);
  const ARCHIVED_PER_PAGE = 20;

  const taskModals = useTaskModals({
    customTasks,
    addTask,
    updateTask,
    deleteTask,
    archiveTask,
    completeTask,
    convertTaskToQuest,
  });

  const habitModals = useHabitModals({
    addHabit,
    updateHabit,
    deleteHabit,
  });

  const { t } = useTranslation();

  const lockedTaskMetaById = useMemo<Record<string, LockedTaskMeta>>(() => {
    const meta: Record<string, LockedTaskMeta> = {};
    const questById = new Map(mainQuests.map((q) => [q.id, q]));
    const seasonById = new Map(activeSeasons.map((s) => [s.id, s]));

    customTasks.forEach((task) => {
      const linkedQuestId = task.linkedMainQuestId || task.linkedQuestId;
      if (linkedQuestId) {
        const quest = questById.get(linkedQuestId);
        const effectiveQuestStatus = quest ? getEffectiveQuestStatus(quest, activeSeasons) : undefined;
        if (effectiveQuestStatus === 'locked') {
          meta[task.id] = { type: 'quest', unlockTime: quest?.unlockTime };
          return;
        }
      }

      const linkedSeasonId = task.linkedSeasonId || task.seasonId;
      if (linkedSeasonId) {
        const season = seasonById.get(linkedSeasonId);
        if (season && getEffectiveSeasonStatus(season) === 'locked') {
          meta[task.id] = { type: 'season', unlockTime: season.startDate };
          return;
        }
      }
    });

    return meta;
  }, [customTasks, mainQuests, activeSeasons]);

  const pausedQuestIds = useMemo(
    () => getPausedQuestIds(mainQuests, activeSeasons),
    [mainQuests, activeSeasons]
  );

  // Abandoned tasks are ignored entirely — they're re-planning residue that shouldn't
  // appear in either the active Daily list or the collapsible Locked section. They
  // remain queryable via CLI/MCP for audits and future cleanup.
  // Tasks under paused quests follow the same Daily visibility rule: pause the
  // project, and its work leaves today's task lists until the quest is resumed.
  const dailyEligibleTasks = useMemo(
    () => customTasks.filter((task) => isDailyEligibleTask(task, pausedQuestIds)),
    [customTasks, pausedQuestIds]
  );
  const lockedTasks = useMemo(
    () => dailyEligibleTasks.filter((task) => Boolean(lockedTaskMetaById[task.id])),
    [dailyEligibleTasks, lockedTaskMetaById]
  );
  const visibleTasks = useMemo(
    () => dailyEligibleTasks.filter((task) => !lockedTaskMetaById[task.id]),
    [dailyEligibleTasks, lockedTaskMetaById]
  );
  const activeHabits = useMemo(() => habits.filter((h) => h.active), [habits]);
  const archivedHabits = useMemo(() => habits.filter((h) => !h.active), [habits]);

  // Handlers
  const handleQuickAdd = () => {
    if (!quickTaskName.trim()) return;

    const linkedQuest = quickTaskQuestId
      ? mainQuests.find(q => q.id === quickTaskQuestId)
      : undefined;
    const linkedSeason = !linkedQuest && quickTaskSeasonId
      ? activeSeasons.find(s => s.id === quickTaskSeasonId)
      : undefined;

    const linkType: 'mainQuest' | 'season' | 'none' = linkedQuest
      ? 'mainQuest'
      : linkedSeason
        ? 'season'
        : 'none';

    const important = linkedQuest
      ? linkedQuest.important
      : linkedSeason
        ? linkedSeason.important ?? true
        : false;

    addTask({
      name: quickTaskName.trim(),
      taskType: quickTaskType,
      effort: 'quick',
      important,
      linkType,
      linkedMainQuestId: linkedQuest?.id,
      linkedSeasonId: linkedSeason?.id,
      deadline: quickTaskDate || undefined,
    });

    setQuickTaskName('');
    setQuickTaskDate(toDateKey(new Date()));
    // Keep quest/season selection for convenience
  };

  const handleQuickAddKeyDown = (e: React.KeyboardEvent) => {
    // Prevent triggering during IME composition (e.g., Chinese input)
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      handleQuickAdd();
    }
  };


  const handleArchive = (id: string) => {
    archiveTask(id);
  };

  const handleUnarchive = (id: string) => {
    unarchiveTask(id);
  };

  const handleStartTask = (id: string) => {
    startTask(id);
  };

  const handleStartPomodoro = useCallback((task: CustomTask) => {
    // Request notification permission on user interaction
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
    setLinkedTask(task.id, task.name);
    startPomodoro(task.id, task.name);
  }, [setLinkedTask, startPomodoro]);

  const handlePin = useCallback((id: string) => {
    const task = customTasks.find((t) => t.id === id);
    if (task) {
      updateTask(id, { pinned: !task.pinned });
    }
  }, [customTasks, updateTask]);

  return (
    <PageContainer>
      <PageHeader>
        <PageTitle>
          💫 {t('daily.title')}
          <AutoDraftStatus />
        </PageTitle>

        <HeaderActions>
          <Button variant="secondary" onClick={() => setIsSuccessModalOpen(true)}>
            📝 {t('daily.success_btn')}
          </Button>

          <Button variant="secondary" onClick={refreshTaskImportance} title={t('daily.refresh_importance')}>
            🔄 {t('daily.refresh_btn')}
          </Button>

          <Button onClick={taskModals.openAddModal}>
            ➕ {t('daily.add_task_btn')}
          </Button>
        </HeaderActions>
      </PageHeader>

      <QuickAddForm>
        <VisuallyHiddenLabel htmlFor="quick-add-task">{t('daily.quick_add_aria')}</VisuallyHiddenLabel>
        <QuickInput
          type="text"
          id="quick-add-task"
          name="quickTaskName"
          aria-label={t('daily.quick_add_aria')}
          value={quickTaskName}
          onChange={(e) => setQuickTaskName(e.target.value)}
          onKeyDown={handleQuickAddKeyDown}
          placeholder={t('daily.quick_add_placeholder')}
        />
        <VisuallyHiddenLabel htmlFor="quick-add-type">{t('task.label_type')}</VisuallyHiddenLabel>
        <QuickSelect
          id="quick-add-type"
          name="quickTaskType"
          aria-label={t('task.label_type')}
          value={quickTaskType}
          onChange={(e) => setQuickTaskType(e.target.value as TaskType)}
        >
          <option value="creative">{t('task.type_creative')}</option>
          <option value="tax">{t('task.type_tax')}</option>
          <option value="maintenance">{t('task.type_maintenance')}</option>
        </QuickSelect>
        <DatePicker
          ariaLabel={t('daily.deadline_aria')}
          value={quickTaskDate}
          onChange={(iso) => setQuickTaskDate(iso)}
        />
        <VisuallyHiddenLabel htmlFor="quick-add-quest">{t('daily.link_quest_aria')}</VisuallyHiddenLabel>
        <QuickSelect
          id="quick-add-quest"
          name="quickTaskQuest"
          aria-label={t('daily.link_quest_aria')}
          value={quickTaskQuestId}
          onChange={(e) => {
            const v = e.target.value;
            setQuickTaskQuestId(v);
            if (v) setQuickTaskSeasonId('');
          }}
        >
          <option value="">{t('daily.no_link')}</option>
          {mainQuests
            .filter((q) => getEffectiveQuestStatus(q, activeSeasons) === 'active')
            .map((quest) => (
              <option key={quest.id} value={quest.id}>
                🎯 {quest.title}
              </option>
            ))}
        </QuickSelect>
        <VisuallyHiddenLabel htmlFor="quick-add-season">{t('daily.link_season_aria')}</VisuallyHiddenLabel>
        <QuickSelect
          id="quick-add-season"
          name="quickTaskSeason"
          aria-label={t('daily.link_season_aria')}
          value={quickTaskSeasonId}
          onChange={(e) => {
            const v = e.target.value;
            setQuickTaskSeasonId(v);
            if (v) setQuickTaskQuestId('');
          }}
        >
          <option value="">{t('daily.no_link')}</option>
          {activeSeasons
            .filter((s) => getEffectiveSeasonStatus(s) === 'active')
            .map((season) => (
              <option key={season.id} value={season.id}>
                📜 {season.name}
              </option>
            ))}
        </QuickSelect>
        <Button onClick={handleQuickAdd} disabled={!quickTaskName.trim()}>
          {t('daily.add_btn')}
        </Button>
      </QuickAddForm>

      <DailyStatsRow />

      <DailyLayoutGrid>
        <ColStack>
          <AccordionSection title={`⏱️ ${t('daily.time_utilization.title')}`}>
            <ChartsRow>
              <ChartCell>
                <ChartCellHeader>
                  <ChartCellTitle>{t('daily.time_utilization.manual')}</ChartCellTitle>
                  <ChartCellMeta>{t('daily.chart.total_hours', { hours: (manualTrackedMinutes / 60).toFixed(1) })}</ChartCellMeta>
                </ChartCellHeader>
                <TimeAllocationChart embedded hideHeader onTotalMinutesChange={setManualTrackedMinutes} />
              </ChartCell>
              <ChartCell>
                <ChartCellHeader>
                  <ChartCellTitle>{t('daily.time_utilization.aw')}</ChartCellTitle>
                  <ChartCellMeta>{t('daily.chart.total_hours', { hours: (awTrackedMinutes / 60).toFixed(1) })}</ChartCellMeta>
                </ChartCellHeader>
                <ActivityWatchUsageChart embedded hideHeader onTotalMinutesChange={setAwTrackedMinutes} />
              </ChartCell>
            </ChartsRow>
          </AccordionSection>
          <TasksTodayPanel
            controls={
              <>
                <ViewToggle>
                  <ViewButton
                    $active={viewMode === 'matrix'}
                    onClick={() => setViewMode('matrix')}
                  >
                    📊 {t('daily.view_matrix')}
                  </ViewButton>
                  <ViewButton
                    $active={viewMode === 'effort'}
                    onClick={() => setViewMode('effort')}
                  >
                    🧮 {t('daily.view_effort')}
                  </ViewButton>
                  <ViewButton
                    $active={viewMode === 'list'}
                    onClick={() => setViewMode('list')}
                  >
                    📋 {t('daily.view_list')}
                  </ViewButton>
                </ViewToggle>
              </>
            }
            meta={`${visibleTasks.filter((t) => t.completed).length} of ${visibleTasks.length} done`}
          >
            {(viewMode === 'matrix' || viewMode === 'effort') ? (
              <>
                {viewMode === 'matrix' ? (
                  <MatrixView
                    tasks={visibleTasks}
                    onComplete={taskModals.handleComplete}
                    onEdit={taskModals.openEditModal}
                    onDelete={taskModals.openDeleteModal}
                    onArchive={handleArchive}
                    onPin={handlePin}
                    onStart={handleStartTask}
                    onStartPomodoro={handleStartPomodoro}
                    onConvertToQuest={taskModals.requestConvertToQuest}
                    onQuickUpdate={updateTask}
                    onDoDComplete={taskModals.requestDoDComplete}
                  />
                ) : (
                  <EffortImpactMatrix
                    tasks={visibleTasks}
                    onComplete={taskModals.handleComplete}
                    onEdit={taskModals.openEditModal}
                    onDelete={taskModals.openDeleteModal}
                    onArchive={handleArchive}
                    onPin={handlePin}
                    onStart={handleStartTask}
                    onStartPomodoro={handleStartPomodoro}
                    onConvertToQuest={taskModals.requestConvertToQuest}
                    onQuickUpdate={updateTask}
                    onDoDComplete={taskModals.requestDoDComplete}
                  />
                )}
                {visibleTasks.some(t => t.completed) && (
                  <div style={{ marginTop: '24px' }}>
                    <h4 style={{
                      margin: '0 0 12px',
                      fontSize: '0.9rem',
                      color: '#6b7280',
                      borderBottom: '1px solid #e5e7eb',
                      paddingBottom: '8px'
                    }}>
                      ✅ {t('daily.completed_today')} ({visibleTasks.filter(t => t.completed).length})
                    </h4>
                    <TaskList
                      tasks={visibleTasks.filter(t => t.completed)}
                      onComplete={taskModals.handleComplete}
                      onEdit={taskModals.openEditModal}
                      onDelete={taskModals.openDeleteModal}
                      onArchive={handleArchive}
                      onQuickUpdate={updateTask}
                      onPin={handlePin}
                      onStartPomodoro={handleStartPomodoro}
                      onConvertToQuest={taskModals.requestConvertToQuest}
                      onDoDComplete={taskModals.requestDoDComplete}
                      showCompleted={true}
                    />
                  </div>
                )}
              </>
            ) : (
              <TaskList
                tasks={visibleTasks}
                onComplete={taskModals.handleComplete}
                onEdit={taskModals.openEditModal}
                onDelete={taskModals.openDeleteModal}
                onArchive={handleArchive}
                onQuickUpdate={updateTask}
                onPin={handlePin}
                onStart={handleStartTask}
                onStartPomodoro={handleStartPomodoro}
                onConvertToQuest={taskModals.requestConvertToQuest}
                onDoDComplete={taskModals.requestDoDComplete}
                emptyMessage={t('daily.empty_tasks')}
              />
            )}
          </TasksTodayPanel>
        </ColStack>

        <ColStack>
          <PomodoroInlineCard />
          <HabitsPanel onManage={habitModals.openHabitManage} />
          <RewardsListPanel />
        </ColStack>
      </DailyLayoutGrid>

      <MoreViewsHeading>More views</MoreViewsHeading>

      <AccordionSection
        title={`🔒 ${t('daily.locked_title')} (${lockedTasks.length})`}
      >
        <LockedTaskList
          tasks={lockedTasks}
          lockMetaByTaskId={lockedTaskMetaById}
          onEdit={taskModals.openEditModal}
          onDelete={taskModals.openDeleteModal}
          emptyMessage={t('daily.empty_locked')}
        />
      </AccordionSection>

      <AccordionSection
        title={`📦 ${t('daily.archived_title')} (${archivedTasks.length})`}
      >
        {archivedTasks.length > 0 && (
          <ArchivedActions>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => taskModals.setConfirmState({ type: 'clearArchived' })}
            >
              🗑️ {t('daily.clear_btn')}
            </Button>
          </ArchivedActions>
        )}
        {archivedTasks.length > 0 ? (
          <>
            <ArchivedTaskList
              tasks={archivedTasks.slice(
                (archivedPage - 1) * ARCHIVED_PER_PAGE,
                archivedPage * ARCHIVED_PER_PAGE
              )}
              onUnarchive={handleUnarchive}
              onDelete={taskModals.openDeleteModal}
              emptyMessage={t('daily.empty_archived')}
            />
            {archivedTasks.length > ARCHIVED_PER_PAGE && (
              <Pagination>
                <PageButton
                  $disabled={archivedPage === 1}
                  onClick={() => setArchivedPage((p) => Math.max(1, p - 1))}
                  disabled={archivedPage === 1}
                >
                  {t('daily.prev_page')}
                </PageButton>
                <PageInfo>
                  {archivedPage} / {Math.ceil(archivedTasks.length / ARCHIVED_PER_PAGE)}
                </PageInfo>
                <PageButton
                  $disabled={archivedPage >= Math.ceil(archivedTasks.length / ARCHIVED_PER_PAGE)}
                  onClick={() => setArchivedPage((p) => Math.min(Math.ceil(archivedTasks.length / ARCHIVED_PER_PAGE), p + 1))}
                  disabled={archivedPage >= Math.ceil(archivedTasks.length / ARCHIVED_PER_PAGE)}
                >
                  {t('daily.next_page')}
                </PageButton>
              </Pagination>
            )}
          </>
        ) : (
          <p style={{ color: '#888', fontSize: '0.9rem' }}>{t('daily.empty_archived')}</p>
        )}
      </AccordionSection>

      {/* Modals. `key={editing?.id ?? 'new'}` forces React to unmount on
          target change so the form's internal useForm/useState doesn't bleed
          between an "edit X" session and a subsequent "create" session. */}
      <HabitFormModal
        key={`habit-${habitModals.editingHabit?.id ?? 'new'}`}
        isOpen={habitModals.isHabitModalOpen}
        onClose={habitModals.closeHabitForm}
        onSubmit={habitModals.submitHabit}
        habit={habitModals.editingHabit}
      />

      <Modal
        isOpen={habitModals.isHabitManageOpen}
        onClose={habitModals.closeHabitManage}
        title={t('daily.habit_quick_manage')}
        size="lg"
      >
        <RecurringManageHeader>
          <Button size="sm" onClick={habitModals.openAddHabit}>
            {t('recurring.add_habit')}
          </Button>
        </RecurringManageHeader>
        <HabitList
          habits={activeHabits}
          onCheckIn={checkInHabit}
          onEdit={habitModals.openEditHabit}
          onDelete={habitModals.requestDeleteHabit}
          onArchive={archiveHabit}
          onReorder={(dragId, targetId) => reorderHabits(dragId, targetId, false)}
          compact
        />

        {archivedHabits.length > 0 && (
          <ArchivedSection style={{ marginTop: '16px' }}>
            <ArchivedHeader>
              <ArchivedTitle>
                {t('recurring.archived_habits')} ({archivedHabits.length})
              </ArchivedTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={habitModals.toggleShowArchivedHabits}
              >
                {habitModals.showArchivedHabits ? t('recurring.hide_archived') : t('recurring.show_archived')}
              </Button>
            </ArchivedHeader>

            {habitModals.showArchivedHabits && (
              <HabitList
                habits={archivedHabits}
                onCheckIn={() => { }}
                onEdit={() => { }}
                onDelete={habitModals.requestDeleteHabit}
                onArchive={() => { }}
                onRestore={unarchiveHabit}
                isArchived
                onReorder={(dragId, targetId) => reorderHabits(dragId, targetId, true)}
                compact
              />
            )}
          </ArchivedSection>
        )}
      </Modal>

      <TaskFormModal
        key={`task-${taskModals.editingTask?.id ?? 'new'}`}
        isOpen={taskModals.isFormModalOpen}
        onClose={taskModals.closeFormModal}
        onSubmit={taskModals.submitForm}
        task={taskModals.editingTask}
        mainQuests={mainQuests}
        seasons={activeSeasons}
      />

      <TaskReviewModal
        isOpen={taskModals.isReviewModalOpen}
        onClose={taskModals.closeReviewModal}
        onSubmit={taskModals.submitReview}
        task={taskModals.completingTask}
      />

      <ConfirmModal
        isOpen={taskModals.isDeleteModalOpen}
        onClose={taskModals.closeDeleteModal}
        onConfirm={taskModals.confirmDelete}
        title={t('daily.delete_task_title')}
        message={t('daily.delete_task_confirm')}
        confirmText={t('daily.delete_btn')}
        variant="danger"
      />

      <ConfirmModal
        isOpen={habitModals.isHabitDeleteModalOpen}
        onClose={habitModals.closeDeleteHabit}
        onConfirm={habitModals.confirmDeleteHabit}
        title={t('recurring.delete_confirm_title')}
        message={t('recurring.delete_confirm_msg')}
        confirmText={t('daily.delete_btn')}
        variant="danger"
      />

      <ConfirmModal
        isOpen={taskModals.confirmState?.type === 'convertToQuest'}
        onClose={() => taskModals.setConfirmState(null)}
        onConfirm={taskModals.confirmConvertToQuest}
        title={t('task.item.btn_convert_quest')}
        message={t('daily.convert_quest_confirm')}
      />

      <ConfirmModal
        isOpen={taskModals.confirmState?.type === 'clearArchived'}
        onClose={() => taskModals.setConfirmState(null)}
        onConfirm={() => { clearArchivedTasks(); taskModals.setConfirmState(null); }}
        title={t('daily.clear_btn')}
        message={t('daily.clear_archived_confirm')}
        variant="danger"
      />

      {/* DoD Completion Modal */}
      <DoDCompletionModal
        isOpen={taskModals.isDoDModalOpen}
        taskTitle={taskModals.dodCompletingTask?.name || ''}
        checklistCount={taskModals.dodCompletingTask?.checklist?.length || 5}
        onConfirmComplete={taskModals.confirmDoDComplete}
        onAddMore={taskModals.addMoreDoD}
        onCancel={taskModals.closeDoDModal}
      />

      {/* Daily Success Modal */}
      <DailySuccessModal
        isOpen={isSuccessModalOpen}
        onClose={() => setIsSuccessModalOpen(false)}
      />
    </PageContainer>
  );
}

export default DailyPage;
