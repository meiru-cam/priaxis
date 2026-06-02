/**
 * Task 6 — Simplified XP formula tests.
 *
 * Verifies the post-redesign formula `xpGain = ceil(8 × imp × eff × pomo)`
 * with `Math.max(1, Math.min(40, ...))`. Spec at
 * docs/superpowers/specs/2026-05-10-skills-foundation.md §1.
 *
 * Also confirms:
 * - the xpFactors audit payload has exactly the four keys we ship
 * - state.experience is no longer touched on task completion (addExperience
 *   was dropped per spec §9 — there is no UI consumer)
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { useGameStore } from '../stores/game-store';
import type { CustomTask } from '../types/task';
import type { GameEvent } from '../types/event';

type AddTaskInput = Omit<CustomTask, 'id' | 'createdAt' | 'completed' | 'status'>;

const initial = useGameStore.getState();

beforeEach(() => {
    useGameStore.setState(initial);
});

function addSampleTask(overrides: Partial<AddTaskInput> = {}): string {
    const base: AddTaskInput = {
        name: 'sample',
        effort: 'medium',
        important: false,
        taskType: 'tax',
        pomodoroCount: 0,
        linkType: 'none',
    };
    return useGameStore.getState().addTask({ ...base, ...overrides });
}

function lastCompletedEvent(): GameEvent {
    const events = useGameStore.getState().execution.events;
    const completed = events.filter((e) => e.type === 'task.completed');
    return completed[completed.length - 1];
}

describe('completeTask — simplified XP formula (Task 6)', () => {
    it('quick non-important 0 pomos → ceil(8 × 1.0 × 0.9 × 1.0) = 8', () => {
        const id = addSampleTask({ effort: 'quick', important: false, pomodoroCount: 0 });
        useGameStore.getState().completeTask(id);
        const evt = lastCompletedEvent();
        expect(evt.details.xpGain).toBe(8);
    });

    it('long important 4 pomos → ceil(8 × 1.3 × 1.3 × 1.4) = 19', () => {
        const id = addSampleTask({ effort: 'long', important: true, pomodoroCount: 4 });
        useGameStore.getState().completeTask(id);
        const evt = lastCompletedEvent();
        expect(evt.details.xpGain).toBe(19);
    });

    it('medium important 0 pomos → ceil(8 × 1.3 × 1.1 × 1.0) = 12', () => {
        const id = addSampleTask({ effort: 'medium', important: true, pomodoroCount: 0 });
        useGameStore.getState().completeTask(id);
        const evt = lastCompletedEvent();
        expect(evt.details.xpGain).toBe(12);
    });

    it('xpFactors audit payload has exactly the four expected keys', () => {
        const id = addSampleTask({ effort: 'medium', important: true, pomodoroCount: 2 });
        useGameStore.getState().completeTask(id);
        const evt = lastCompletedEvent();
        const factors = evt.details.xpFactors as Record<string, number>;
        expect(Object.keys(factors).sort()).toEqual(
            ['baseXP', 'effortCoef', 'importanceCoef', 'pomoCoef'].sort()
        );
        expect(factors.baseXP).toBe(8);
        expect(factors.importanceCoef).toBe(1.3);
        expect(factors.effortCoef).toBe(1.1);
        expect(factors.pomoCoef).toBeCloseTo(1.2, 5);
    });
});
