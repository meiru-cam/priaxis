import { useCallback, useState } from 'react';
import type { ChecklistItem, CustomTask, ReviewDetails } from '../../../types/task';
import type { TaskReviewData } from '../components/TaskReviewModal';

type ConfirmKind = 'convertToQuest' | 'clearArchived';
type ConfirmState = { type: ConfirmKind; data?: { taskId?: string } } | null;

interface TaskModalsDeps {
  customTasks: CustomTask[];
  addTask: (task: Omit<CustomTask, 'id' | 'createdAt' | 'completed' | 'status'>) => string;
  updateTask: (id: string, patch: Partial<CustomTask>) => void;
  deleteTask: (id: string) => void;
  archiveTask: (id: string) => void;
  completeTask: (
    id: string,
    review?: string,
    actualEnergyCost?: number,
    actualTimeCost?: number,
    reviewSatisfaction?: number,
    reviewDetails?: ReviewDetails,
  ) => void;
  convertTaskToQuest: (id: string) => void;
}

/**
 * Owns the local state and handlers for every task-scoped modal on the
 * Daily page: form (add/edit), review, delete confirm, convert-to-quest,
 * DoD completion. Returns a flat record so `DailyPage.tsx` can thread the
 * pieces it needs into JSX without each component pulling its own hook.
 */
export function useTaskModals(deps: TaskModalsDeps) {
  const { customTasks, addTask, updateTask, deleteTask, archiveTask, completeTask, convertTaskToQuest } = deps;

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<CustomTask | null>(null);

  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [completingTask, setCompletingTask] = useState<CustomTask | null>(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<ConfirmState>(null);

  const [isDoDModalOpen, setIsDoDModalOpen] = useState(false);
  const [dodCompletingTask, setDodCompletingTask] = useState<CustomTask | null>(null);

  const openAddModal = useCallback(() => {
    setEditingTask(null);
    setIsFormModalOpen(true);
  }, []);

  const openEditModal = useCallback((task: CustomTask) => {
    setEditingTask(task);
    setIsFormModalOpen(true);
  }, []);

  const closeFormModal = useCallback(() => {
    setIsFormModalOpen(false);
  }, []);

  const submitForm = useCallback((taskData: Partial<CustomTask>) => {
    if (editingTask) {
      updateTask(editingTask.id, taskData);
    } else {
      addTask(taskData as Omit<CustomTask, 'id' | 'createdAt' | 'completed' | 'status'>);
    }
  }, [editingTask, addTask, updateTask]);

  const handleComplete = useCallback((id: string) => {
    const task = customTasks.find((t) => t.id === id);
    if (task && !task.completed) {
      setCompletingTask(task);
      setIsReviewModalOpen(true);
    } else if (task && task.completed) {
      updateTask(id, { completed: false, completedAt: undefined });
    }
  }, [customTasks, updateTask]);

  const submitReview = useCallback((reviewData: TaskReviewData) => {
    if (!completingTask) return;
    completeTask(
      completingTask.id,
      reviewData.review,
      reviewData.actualEnergy,
      reviewData.actualTime,
      reviewData.satisfaction,
      reviewData.reviewDetails,
    );
    archiveTask(completingTask.id);
  }, [completingTask, completeTask, archiveTask]);

  const closeReviewModal = useCallback(() => {
    setIsReviewModalOpen(false);
    setCompletingTask(null);
  }, []);

  const openDeleteModal = useCallback((id: string) => {
    setDeletingTaskId(id);
    setIsDeleteModalOpen(true);
  }, []);

  const closeDeleteModal = useCallback(() => {
    setIsDeleteModalOpen(false);
  }, []);

  const confirmDelete = useCallback(() => {
    if (deletingTaskId) {
      deleteTask(deletingTaskId);
      setDeletingTaskId(null);
    }
    setIsDeleteModalOpen(false);
  }, [deletingTaskId, deleteTask]);

  const requestConvertToQuest = useCallback((id: string) => {
    setConfirmState({ type: 'convertToQuest', data: { taskId: id } });
  }, []);

  const confirmConvertToQuest = useCallback(() => {
    if (confirmState?.type === 'convertToQuest' && confirmState.data?.taskId) {
      convertTaskToQuest(confirmState.data.taskId);
    }
    setConfirmState(null);
  }, [confirmState, convertTaskToQuest]);

  const requestDoDComplete = useCallback((task: CustomTask) => {
    setDodCompletingTask(task);
    setIsDoDModalOpen(true);
  }, []);

  const confirmDoDComplete = useCallback(() => {
    if (dodCompletingTask) {
      setCompletingTask(dodCompletingTask);
      setIsReviewModalOpen(true);
    }
    setIsDoDModalOpen(false);
    setDodCompletingTask(null);
  }, [dodCompletingTask]);

  const addMoreDoD = useCallback((newItems: string[]) => {
    if (dodCompletingTask) {
      const existingChecklist = dodCompletingTask.checklist || [];
      const newChecklist: ChecklistItem[] = [
        ...existingChecklist,
        ...newItems.map((text) => ({
          id: crypto.randomUUID(),
          text,
          completed: false,
        })),
      ];
      updateTask(dodCompletingTask.id, { checklist: newChecklist });
    }
    setIsDoDModalOpen(false);
    setDodCompletingTask(null);
  }, [dodCompletingTask, updateTask]);

  const closeDoDModal = useCallback(() => {
    setIsDoDModalOpen(false);
    setDodCompletingTask(null);
  }, []);

  return {
    // form
    isFormModalOpen,
    editingTask,
    openAddModal,
    openEditModal,
    closeFormModal,
    submitForm,
    // review
    isReviewModalOpen,
    completingTask,
    handleComplete,
    submitReview,
    closeReviewModal,
    // delete
    isDeleteModalOpen,
    openDeleteModal,
    closeDeleteModal,
    confirmDelete,
    // confirm (convertToQuest + clearArchived share this)
    confirmState,
    setConfirmState,
    requestConvertToQuest,
    confirmConvertToQuest,
    // dod
    isDoDModalOpen,
    dodCompletingTask,
    requestDoDComplete,
    confirmDoDComplete,
    addMoreDoD,
    closeDoDModal,
  };
}
