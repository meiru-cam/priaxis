/**
 * Task 8 — quest-slice classifier hooks.
 *
 * Verifies that:
 *   1. `addQuest` fires the classifier and patches `quest.skills` on success.
 *   2. `updateQuest({ title })` re-fires the classifier.
 *   3. `updateQuest({ deadline })` does NOT fire the classifier.
 *   4. Classifier returning `{ skills: [] }` leaves `quest.skills` undefined.
 *
 * Spec: docs/superpowers/specs/2026-05-10-skills-foundation.md §6
 *
 * Mocking strategy: we intercept `globalThis.fetch` rather than `vi.mock`-ing
 * the classifier module. The slice's import of `classifyQuestSkills` is bound
 * at module-eval time inside the setup-rtl chain, before this file's vi.mock
 * could take effect. Spying on fetch is more robust and exercises the real
 * client wrapper too.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useGameStore } from '../stores/game-store';
import type { MainQuest } from '../types/task';
import * as emitMod from '../lib/telemetry/emit';

// The classifier client checks BRIDGE_TOKEN at runtime; in tests it's empty
// so the real client returns early without calling fetch. We patch the
// imported binding (BRIDGE_TOKEN is exported from src/lib/bridge but is a
// const — we can't override it). Instead, mock fetch to satisfy the success
// path: when fetch IS called, we know classification fired; if fetch is NOT
// called, either classification didn't fire OR the no-token early-return hit.
//
// To distinguish, we set a token on import.meta.env at runtime via vi.stubEnv.
import { BRIDGE_URL } from '../lib/bridge';

const initial = useGameStore.getState();
const fetchSpy = vi.fn();
let emitSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
    vi.stubEnv('VITE_BRIDGE_TOKEN', 'test-token');
    useGameStore.setState(initial);
    fetchSpy.mockReset();
    // Default: success with empty skills
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ skills: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetchSpy);
    // Suppress telemetry emit calls — they fire fetch('/api/telemetry') as a
    // side-effect of task mutators, which would consume mockResolvedValueOnce
    // responses intended for the classify endpoint.
    emitSpy = vi.spyOn(emitMod, 'emitEntityEvent').mockImplementation(() => {});
});

afterEach(() => {
    emitSpy.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

type AddQuestInput = Omit<MainQuest, 'id' | 'createdAt'>;

function makeMinimalQuest(overrides: Partial<AddQuestInput> = {}): AddQuestInput {
    return {
        title: 'Ship docs',
        progressType: 'percentage',
        progress: 0,
        status: 'active',
        important: false,
        ...overrides,
    };
}

// Wait long enough for the fire-and-forget Promise to resolve.
const flush = (ms = 50) => new Promise((r) => setTimeout(r, ms));

function classifyEndpointCalls(): unknown[] {
    return fetchSpy.mock.calls.filter(([url]) =>
        typeof url === 'string' && url === `${BRIDGE_URL}/classify-quest-skills`
    );
}

describe('quest-slice — classifier hook (Task 8)', () => {
    it('addQuest triggers the classifier and patches quest.skills on success', async () => {
        fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({
            skills: ['Writing', 'Systems Thinking'],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

        const id = useGameStore.getState().addQuest(makeMinimalQuest({
            title: 'Write the spec',
            definitionOfDone: 'Draft + review + publish',
        }));

        await flush();

        const calls = classifyEndpointCalls();
        expect(calls.length).toBe(1);
        const body = JSON.parse((calls[0] as [string, RequestInit])[1].body as string);
        expect(body.title).toBe('Write the spec');
        expect(body.definitionOfDone).toBe('Draft + review + publish');

        const quest = useGameStore.getState().entities.quests.find((q) => q.id === id);
        expect(quest?.skills).toEqual(['Writing', 'Systems Thinking']);
    });

    it('updateQuest with a title change triggers re-classification', async () => {
        // Seed via direct setState so addQuest's classifier call doesn't pollute the count.
        const seed: MainQuest = {
            ...makeMinimalQuest({ title: 'Original title' }),
            id: 'mq-test-1',
            createdAt: new Date().toISOString(),
        };
        useGameStore.setState((s) => ({ entities: { ...s.entities, quests: [...s.entities.quests, seed] } }));

        fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({
            skills: ['Reaching Out'],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

        useGameStore.getState().updateQuest('mq-test-1', { title: 'Renamed quest' });

        await flush();

        const calls = classifyEndpointCalls();
        expect(calls.length).toBe(1);
        const body = JSON.parse((calls[0] as [string, RequestInit])[1].body as string);
        expect(body.title).toBe('Renamed quest');

        const quest = useGameStore.getState().entities.quests.find((q) => q.id === 'mq-test-1');
        expect(quest?.skills).toEqual(['Reaching Out']);
    });

    it('updateQuest with only a deadline change does NOT trigger the classifier', async () => {
        const seed: MainQuest = {
            ...makeMinimalQuest({ title: 'Static quest' }),
            id: 'mq-test-2',
            createdAt: new Date().toISOString(),
        };
        useGameStore.setState((s) => ({ entities: { ...s.entities, quests: [...s.entities.quests, seed] } }));

        useGameStore.getState().updateQuest('mq-test-2', { deadline: '2026-12-31' });

        await flush();

        expect(classifyEndpointCalls().length).toBe(0);
    });

    it('classifier returning empty skills leaves quest.skills unset', async () => {
        // Default fetch mock returns { skills: [] } — keep it.
        const id = useGameStore.getState().addQuest(makeMinimalQuest({ title: 'Vague quest' }));

        await flush();

        expect(classifyEndpointCalls().length).toBe(1);
        const quest = useGameStore.getState().entities.quests.find((q) => q.id === id);
        expect(quest?.skills).toBeUndefined();
    });

    it('convertTaskToQuest triggers the classifier on the new quest', async () => {
        // Create a task to promote. addTask doesn't fire the classifier, so the
        // call count after promotion isolates the convertTaskToQuest hook.
        const taskId = useGameStore.getState().addTask({
            name: 'Promote me',
            description: '',
            important: false,
            effort: 'quick',
            taskType: 'creative',
            linkType: 'none',
        });

        fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({
            skills: ['Storytelling'],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

        const newQuestId = useGameStore.getState().convertTaskToQuest(taskId);
        expect(newQuestId).toBeTruthy();

        await flush();

        const calls = classifyEndpointCalls();
        expect(calls.length).toBe(1);
        const body = JSON.parse((calls[0] as [string, RequestInit])[1].body as string);
        expect(body.title).toBe('Promote me');

        const quest = useGameStore.getState().entities.quests.find((q) => q.id === newQuestId);
        expect(quest?.skills).toEqual(['Storytelling']);
    });
});
