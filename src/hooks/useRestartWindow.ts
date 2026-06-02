/**
 * useRestartWindow - Restart window detection and auto-prompt
 *
 * Extracted from App.tsx. Detects pending restart windows and manages
 * the restart modal state.
 */

import { useState, useEffect } from 'react';
import { useGameStore } from '../stores';
import { selectActiveSeasons, selectRestartWindows, selectRestartLog } from '../stores/selectors';

// ==================== Types ====================

export interface PendingRestartWindow {
    windowId: 'restart_jan_1' | 'restart_jun_18';
    windowYear: number;
    isCatchUp: boolean;
}

// ==================== Helpers ====================

function parseMonthDayDate(year: number, monthDay: string): Date | null {
    const parts = monthDay.split('-');
    if (parts.length !== 2) return null;
    const month = parseInt(parts[0], 10);
    const day = parseInt(parts[1], 10);
    if (isNaN(month) || isNaN(day)) return null;
    const d = new Date(year, month - 1, day);
    d.setHours(0, 0, 0, 0);
    if (d.getMonth() !== month - 1 || d.getDate() !== day) return null;
    return d;
}

function toMonthDay(date: Date): string {
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${m}-${d}`;
}

// ==================== Hook ====================

export function useRestartWindow() {
    const restartWindows = useGameStore(selectRestartWindows);
    const restartExecutionLog = useGameStore(selectRestartLog);
    const activeSeasons = useGameStore(selectActiveSeasons);
    const [pendingRestart, setPendingRestart] = useState<PendingRestartWindow | null>(null);
    const [showRestartModal, setShowRestartModal] = useState(false);
    const [dismissedRestartKey, setDismissedRestartKey] = useState<string | null>(null);

    useEffect(() => {
        // Don't show restart modal if there are no seasons to restart
        if (!activeSeasons || activeSeasons.length === 0) return;

        const enabledWindows = restartWindows.filter((w) => w.enabled);
        if (enabledWindows.length === 0) return;

        const now = new Date();
        now.setHours(0, 0, 0, 0);
        const currentYear = now.getFullYear();
        const todayMonthDay = toMonthDay(now);

        const candidates: Array<{ windowId: PendingRestartWindow['windowId']; windowYear: number; date: Date; monthDay: string }> = [];
        enabledWindows.forEach((w) => {
            const date = parseMonthDayDate(currentYear, w.monthDay);
            if (!date) return;
            if (date.getTime() <= now.getTime()) {
                candidates.push({
                    windowId: w.id,
                    windowYear: currentYear,
                    date,
                    monthDay: w.monthDay,
                });
            }
        });

        // Process earlier restart windows first when multiple are pending in the same year.
        candidates.sort((a, b) => a.date.getTime() - b.date.getTime());

        const pending = candidates.find((candidate) => {
            return !restartExecutionLog.some(
                (log) => log.windowId === candidate.windowId && log.windowYear === candidate.windowYear
            );
        });

        if (!pending) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- sync with external pending state
            setPendingRestart(null);
            return;
        }

        const pendingKey = `${pending.windowId}:${pending.windowYear}`;
        if (dismissedRestartKey === pendingKey) return;

        setPendingRestart({
            windowId: pending.windowId,
            windowYear: pending.windowYear,
            isCatchUp: todayMonthDay !== pending.monthDay,
        });
        setShowRestartModal(true);
    }, [restartWindows, restartExecutionLog, dismissedRestartKey, activeSeasons]);

    const dismissRestart = () => {
        setShowRestartModal(false);
        if (pendingRestart) {
            setDismissedRestartKey(`${pendingRestart.windowId}:${pendingRestart.windowYear}`);
        }
    };

    const completeRestart = () => {
        setShowRestartModal(false);
        setDismissedRestartKey(null);
    };

    return {
        pendingRestart,
        showRestartModal,
        dismissRestart,
        completeRestart,
    };
}
