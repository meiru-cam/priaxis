/**
 * Tests for deriveSkillXPMap / deriveSkillTotalXP
 *
 * Confirmed event shape (personal-skills-slice.ts:101-108):
 *   type: 'skill.xp.v2'
 *   entity: { type: 'task', id: ctx.taskId, name: '' }
 *   details: { skill: skillName, xp: number, questId?, value? }
 *
 * Skills are keyed by name (string). The addSkillXP writer guards
 * xp > 0, so no negative amounts will appear in real data, but the
 * deriver is defensive and still handles them.
 */

import { describe, it, expect } from 'vitest';
import { deriveSkillXPMap, deriveSkillTotalXP } from '../../lib/skills/derive-skill-xp';
import type { GameEvent } from '../../types/event';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BASE_RELATIONS = {
    causes: [],
    causedBy: [],
    subevents: [],
    parentEvent: null,
    before: [],
    after: [],
    concurrent: [],
};

function makeSkillXPEvent(
    id: string,
    skillName: string,
    xp: number,
    questId?: string,
): GameEvent {
    return {
        id,
        type: 'skill.xp.v2',
        timestamp: `2026-05-20T10:00:00.000Z`,
        entity: { type: 'task', id: 'task-1', name: '' },
        details: {
            skill: skillName,
            xp,
            ...(questId ? { questId } : {}),
        },
        relations: BASE_RELATIONS,
        analysis: null,
    };
}

function makeOtherEvent(id: string): GameEvent {
    return {
        id,
        type: 'task.completed',
        timestamp: `2026-05-20T10:00:00.000Z`,
        entity: { type: 'task', id: 'task-1', name: 'Some task' },
        details: {},
        relations: BASE_RELATIONS,
        analysis: null,
    };
}

// ---------------------------------------------------------------------------
// deriveSkillXPMap
// ---------------------------------------------------------------------------

describe('deriveSkillXPMap', () => {
    it('sums skill XP events per skill', () => {
        const events: GameEvent[] = [
            makeSkillXPEvent('e1', 'Coding', 10),
            makeSkillXPEvent('e2', 'Coding', 5),
            makeSkillXPEvent('e3', 'Writing', 3),
        ];
        const map = deriveSkillXPMap(events);
        expect(map.get('Coding')).toBe(15);
        expect(map.get('Writing')).toBe(3);
    });

    it('ignores non-skill.xp.v2 events', () => {
        const events: GameEvent[] = [
            makeSkillXPEvent('e1', 'Coding', 10),
            makeOtherEvent('e2'),
        ];
        const map = deriveSkillXPMap(events);
        expect(map.size).toBe(1);
        expect(map.get('Coding')).toBe(10);
    });

    it('returns an empty map for an empty event array', () => {
        const map = deriveSkillXPMap([]);
        expect(map.size).toBe(0);
    });

    it('returns an empty map when there are no skill.xp.v2 events', () => {
        const events: GameEvent[] = [makeOtherEvent('e1'), makeOtherEvent('e2')];
        const map = deriveSkillXPMap(events);
        expect(map.size).toBe(0);
    });

    it('skips events with missing or invalid skill name', () => {
        const events: GameEvent[] = [
            // skill field is a number — invalid
            {
                id: 'e1',
                type: 'skill.xp.v2',
                timestamp: '2026-05-20T10:00:00.000Z',
                entity: { type: 'task', id: 'task-1', name: '' },
                details: { skill: 42, xp: 10 },
                relations: BASE_RELATIONS,
                analysis: null,
            } as unknown as GameEvent,
            // skill field is absent
            {
                id: 'e2',
                type: 'skill.xp.v2',
                timestamp: '2026-05-20T10:00:00.000Z',
                entity: { type: 'task', id: 'task-1', name: '' },
                details: { xp: 5 },
                relations: BASE_RELATIONS,
                analysis: null,
            },
        ];
        const map = deriveSkillXPMap(events);
        expect(map.size).toBe(0);
    });

    it('skips events with missing or invalid xp amount', () => {
        const events: GameEvent[] = [
            // xp is a string — invalid
            {
                id: 'e1',
                type: 'skill.xp.v2',
                timestamp: '2026-05-20T10:00:00.000Z',
                entity: { type: 'task', id: 'task-1', name: '' },
                details: { skill: 'Coding', xp: 'ten' },
                relations: BASE_RELATIONS,
                analysis: null,
            } as unknown as GameEvent,
            // xp field is absent
            {
                id: 'e2',
                type: 'skill.xp.v2',
                timestamp: '2026-05-20T10:00:00.000Z',
                entity: { type: 'task', id: 'task-1', name: '' },
                details: { skill: 'Coding' },
                relations: BASE_RELATIONS,
                analysis: null,
            },
        ];
        const map = deriveSkillXPMap(events);
        expect(map.size).toBe(0);
    });

    it('accumulates XP across many events for many skills', () => {
        const events: GameEvent[] = [
            makeSkillXPEvent('e1', 'A', 10),
            makeSkillXPEvent('e2', 'B', 20),
            makeSkillXPEvent('e3', 'A', 5),
            makeSkillXPEvent('e4', 'C', 1),
            makeSkillXPEvent('e5', 'B', 3),
        ];
        const map = deriveSkillXPMap(events);
        expect(map.get('A')).toBe(15);
        expect(map.get('B')).toBe(23);
        expect(map.get('C')).toBe(1);
    });
});

// ---------------------------------------------------------------------------
// deriveSkillTotalXP
// ---------------------------------------------------------------------------

describe('deriveSkillTotalXP', () => {
    it('returns the total XP for a named skill', () => {
        const events: GameEvent[] = [
            makeSkillXPEvent('e1', 'Writing', 10),
            makeSkillXPEvent('e2', 'Writing', 5),
            makeSkillXPEvent('e3', 'Coding', 20),
        ];
        expect(deriveSkillTotalXP(events, 'Writing')).toBe(15);
        expect(deriveSkillTotalXP(events, 'Coding')).toBe(20);
    });

    it('returns 0 for a skill with no events', () => {
        expect(deriveSkillTotalXP([], 'Anything')).toBe(0);
    });

    it('returns 0 for a skill name not present in events', () => {
        const events: GameEvent[] = [makeSkillXPEvent('e1', 'Coding', 50)];
        expect(deriveSkillTotalXP(events, 'Writing')).toBe(0);
    });
});

// ---------------------------------------------------------------------------
// PARITY TEST: derived total matches what the slice writer would accumulate
// ---------------------------------------------------------------------------

describe('deriveSkillXP — parity with addSkillXP writer', () => {
    it('PARITY PIN: simulate 3 addSkillXP calls and compare', () => {
        /**
         * Simulate: addSkillXP('Frontend', 10, ctx)  → creates entry totalXP=10
         *           addSkillXP('Frontend', 5, ctx)   → entry totalXP=15
         *           addSkillXP('Backend',  8, ctx)   → creates entry totalXP=8
         *
         * Each call emits a skill.xp.v2 event with details.skill + details.xp.
         * The registry would end up with Frontend=15, Backend=8.
         * deriveSkillXPMap over the same events MUST return the same totals.
         */
        const events: GameEvent[] = [
            makeSkillXPEvent('e1', 'Frontend', 10),
            makeSkillXPEvent('e2', 'Frontend', 5),
            makeSkillXPEvent('e3', 'Backend', 8),
        ];

        // Simulate what the writer would have accumulated in the registry
        const writerAccumulated: Record<string, number> = {};
        for (const e of events) {
            const skill = e.details.skill as string;
            const xp = e.details.xp as number;
            writerAccumulated[skill] = (writerAccumulated[skill] ?? 0) + xp;
        }

        const map = deriveSkillXPMap(events);

        // Assert parity
        expect(map.get('Frontend')).toBe(writerAccumulated['Frontend']);
        expect(map.get('Backend')).toBe(writerAccumulated['Backend']);
        expect(map.get('Frontend')).toBe(15);
        expect(map.get('Backend')).toBe(8);
    });
});
