import { useCallback, useState } from 'react';
import type { Habit } from '../../../types/task';

type AddHabitInput = Omit<
  Habit,
  'id' | 'createdAt' | 'streak' | 'longestStreak' | 'totalCompletions' | 'completionHistory'
>;

interface HabitModalsDeps {
  addHabit: (habit: AddHabitInput) => string;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  deleteHabit: (id: string) => void;
}

/**
 * Owns the local state and handlers for the habit modals on the Daily
 * page: add/edit form, manage list (with archived-toggle), delete confirm.
 */
export function useHabitModals(deps: HabitModalsDeps) {
  const { addHabit, updateHabit, deleteHabit } = deps;

  const [isHabitModalOpen, setIsHabitModalOpen] = useState(false);
  const [isHabitManageOpen, setIsHabitManageOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [showArchivedHabits, setShowArchivedHabits] = useState(false);

  const [isHabitDeleteModalOpen, setIsHabitDeleteModalOpen] = useState(false);
  const [deletingHabitId, setDeletingHabitId] = useState<string | null>(null);

  const openAddHabit = useCallback(() => {
    setEditingHabit(null);
    setIsHabitModalOpen(true);
  }, []);

  const openHabitManage = useCallback(() => {
    setIsHabitManageOpen(true);
  }, []);

  const closeHabitManage = useCallback(() => {
    setIsHabitManageOpen(false);
  }, []);

  const openEditHabit = useCallback((habit: Habit) => {
    setEditingHabit(habit);
    setIsHabitModalOpen(true);
  }, []);

  const closeHabitForm = useCallback(() => {
    setIsHabitModalOpen(false);
  }, []);

  const submitHabit = useCallback((habitData: Partial<Habit>) => {
    if (editingHabit) {
      updateHabit(editingHabit.id, habitData);
      return;
    }

    addHabit({
      name: habitData.name || '',
      frequencyType: habitData.frequencyType || 'daily',
      active: habitData.active ?? true,
      emoji: habitData.emoji,
      description: habitData.description,
      targetPerDay: habitData.targetPerDay,
      targetDaysPerWeek: habitData.targetDaysPerWeek,
      daysOfWeek: habitData.daysOfWeek,
      effort: habitData.effort,
      reminderTime: habitData.reminderTime,
      seasonId: habitData.seasonId,
      startDate: habitData.startDate,
      endDate: habitData.endDate,
    } as AddHabitInput);
  }, [editingHabit, addHabit, updateHabit]);

  const requestDeleteHabit = useCallback((id: string) => {
    setDeletingHabitId(id);
    setIsHabitDeleteModalOpen(true);
  }, []);

  const confirmDeleteHabit = useCallback(() => {
    if (deletingHabitId) {
      deleteHabit(deletingHabitId);
      setDeletingHabitId(null);
    }
    setIsHabitDeleteModalOpen(false);
  }, [deletingHabitId, deleteHabit]);

  const closeDeleteHabit = useCallback(() => {
    setIsHabitDeleteModalOpen(false);
  }, []);

  const toggleShowArchivedHabits = useCallback(() => {
    setShowArchivedHabits((prev) => !prev);
  }, []);

  return {
    // form
    isHabitModalOpen,
    editingHabit,
    openAddHabit,
    openEditHabit,
    closeHabitForm,
    submitHabit,
    // manage panel
    isHabitManageOpen,
    openHabitManage,
    closeHabitManage,
    showArchivedHabits,
    toggleShowArchivedHabits,
    // delete
    isHabitDeleteModalOpen,
    requestDeleteHabit,
    confirmDeleteHabit,
    closeDeleteHabit,
  };
}
