/**
 * Task 9 — quest-skill-backfill helper.
 *
 * Verifies that:
 *   1. Only `status === 'active'` quests with no skills are classified.
 *   2. Empty classifier response leaves quests un-updated; classifiedCount === 0.
 *
 * Spec: docs/superpowers/specs/2026-05-10-skills-foundation.md §7
 *
 * Mocking strategy: stub `globalThis.fetch` and `vi.stubEnv` because the
 * classifier client binds `import.meta.env.VITE_BRIDGE_TOKEN` at call time
 * and gates fetch behind the token (mirrors quest-slice-classify.test.ts).
 * We also tried `vi.spyOn(classifier, 'classifyQuestSkills')`, but the helper
 * imports the function as a module binding, and the spy didn't intercept the
 * binding — so we mirror the proven fetch-stub pattern from Task 8.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { backfillQuestSkills } from '../lib/quest-skill-backfill';
import { BRIDGE_URL } from '../lib/bridge';
import type { MainQuest, Season } from '../types/task';

const fetchSpy = vi.fn();

beforeEach(() => {
    vi.stubEnv('VITE_BRIDGE_TOKEN', 'test-token');
    fetchSpy.mockReset();
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ skills: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

function makeQuest(overrides: Partial<MainQuest> = {}): MainQuest {
    return {
        id: 'q-' + Math.random().toString(36).slice(2, 9),
        title: 'Some quest',
        progressType: 'percentage',
        progress: 0,
        status: 'active',
        important: false,
        createdAt: new Date().toISOString(),
        ...overrides,
    };
}

function classifyEndpointCalls(): unknown[] {
    return fetchSpy.mock.calls.filter(([url]) =>
        typeof url === 'string' && url === `${BRIDGE_URL}/classify-quest-skills`
    );
}

describe('quest-skill-backfill', () => {
    it('classifies only active quests without skills (skips other statuses & already-classified)', async () => {
        const quests: MainQuest[] = [
            makeQuest({ id: 'q-1', title: 'Active no skills', status: 'active' }),
            makeQuest({ id: 'q-2', title: 'Active with skills', status: 'active', skills: ['Writing'] }),
            makeQuest({ id: 'q-3', title: 'Completed', status: 'completed' }),
            makeQuest({ id: 'q-4', title: 'Archived', status: 'archived' }),
            makeQuest({ id: 'q-5', title: 'Locked', status: 'locked' }),
        ];
        const seasons: Season[] = [];
        const updateQuest = vi.fn();

        // Make the single classifier call return a real skill so we can verify
        // updateQuest is invoked with what the classifier returned.
        fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({
            skills: ['Systems Thinking'],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

        const result = await backfillQuestSkills({
            quests,
            seasons,
            updateQuest,
            registryNames: [],
            gapMs: 0,
        });

        expect(classifyEndpointCalls().length).toBe(1);
        expect(result.attempted).toBe(1);
        expect(result.classifiedCount).toBe(1);
        expect(updateQuest).toHaveBeenCalledTimes(1);
        expect(updateQuest).toHaveBeenCalledWith('q-1', { skills: ['Systems Thinking'] });
    });

    it('empty classifier response leaves quests un-updated; classifiedCount === 0', async () => {
        const quests: MainQuest[] = [
            makeQuest({ id: 'q-1', title: 'Vague A', status: 'active' }),
            makeQuest({ id: 'q-2', title: 'Vague B', status: 'active' }),
        ];
        const updateQuest = vi.fn();

        // Default fetch mock returns { skills: [] } — keep it.
        const result = await backfillQuestSkills({
            quests,
            seasons: [],
            updateQuest,
            registryNames: [],
            gapMs: 0,
        });

        expect(classifyEndpointCalls().length).toBe(2);
        expect(result.attempted).toBe(2);
        expect(result.classifiedCount).toBe(0);
        expect(updateQuest).not.toHaveBeenCalled();
    });
});
