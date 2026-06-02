/**
 * useReminderNotifications - Habit reminder notifications.
 *
 * Extracted from App.tsx. Handles the notification permission prompt and
 * the once-per-minute reminder check. Daily habits remind any day; weekly
 * habits remind only on scheduled days (daysOfWeek) when set, otherwise
 * any weekday.
 */

import { useEffect, useRef } from 'react';
import { useGameStore } from '../stores';
import { useUIStore } from '../stores';
import { selectHabits } from '../stores/selectors';
import { useTranslation } from '../lib/i18n/useTranslation';

/** Format Date → "YYYY-MM-DD" in local timezone */
function toLocalDateKey(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/** Check whether the current HH:MM has reached the target "HH:MM" */
function isTimeReached(now: Date, hhmm: string): boolean {
    const parts = hhmm.split(':');
    if (parts.length < 2) return false;
    const targetH = parseInt(parts[0], 10);
    const targetM = parseInt(parts[1], 10);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const targetMinutes = targetH * 60 + targetM;
    return nowMinutes >= targetMinutes;
}

export function useReminderNotifications() {
    const notificationsEnabled = useUIStore((s) => s.notificationsEnabled);
    const habits = useGameStore(selectHabits);
    const updateHabit = useGameStore((s) => s.updateHabit);
    const { t } = useTranslation();
    const remindedKeysRef = useRef<Set<string>>(new Set());

    // Request notification permission
    useEffect(() => {
        if (!notificationsEnabled) return;
        if (!('Notification' in window)) return;
        if (Notification.permission === 'default') {
            void Notification.requestPermission().catch(() => undefined);
        }
    }, [notificationsEnabled]);

    // Periodic reminder check
    useEffect(() => {
        if (!notificationsEnabled) return;
        if (!('Notification' in window)) return;

        const runReminderCheck = () => {
            if (Notification.permission !== 'granted') return;

            const now = new Date();
            const todayKey = toLocalDateKey(now);
            const dayOfWeek = now.getDay();

            habits.forEach((habit) => {
                if (!habit.active || !habit.reminderTime) return;
                if (habit.lastReminderDate === todayKey) return;
                if (habit.startDate && todayKey < habit.startDate) return;
                if (habit.endDate && todayKey > habit.endDate) return;

                // Weekly habits with specific days only fire on those days.
                if (
                    habit.frequencyType === 'weekly'
                    && Array.isArray(habit.daysOfWeek)
                    && habit.daysOfWeek.length > 0
                    && !habit.daysOfWeek.includes(dayOfWeek)
                ) {
                    return;
                }

                if (!isTimeReached(now, habit.reminderTime)) return;

                const notifyKey = `habit:${habit.id}:${todayKey}`;
                if (remindedKeysRef.current.has(notifyKey)) return;

                new Notification(t('recurring.notification_habit_title'), {
                    body: t('recurring.notification_habit_body', { name: habit.name }),
                });
                remindedKeysRef.current.add(notifyKey);
                updateHabit(habit.id, { lastReminderDate: todayKey });
            });
        };

        runReminderCheck();
        const timer = window.setInterval(runReminderCheck, 60 * 1000);
        return () => {
            window.clearInterval(timer);
        };
    }, [notificationsEnabled, habits, t, updateHabit]);
}
