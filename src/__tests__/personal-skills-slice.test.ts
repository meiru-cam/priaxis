import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { create } from 'zustand';
import { createPersonalSkillsSlice, CURRENT_VALUE_TAGS_BACKFILL_VERSION } from '../stores/slices/personal-skills-slice';
import { createEventSlice } from '../stores/slices/event-slice';
import { deriveSkillXPMap } from '../lib/skills/derive-skill-xp';
import type { PersonalSkillsSlice } from '../stores/slices/personal-skills-slice';
import type { PersonalSkillsState } from '../types/game-data';
import type { GameEvent } from '../types/event';

// Slim nested shape for the test harness — mirrors the AppState clusters the
// slice reads (profile.skills, execution.events). Intentionally NOT
// Partial<GameStore> because the legacy GameStore.addSkillXP signature collides
// with the new PersonalSkillsSlice signature on the same key; the slice itself
// is exercised in isolation here.
type TestStore = {
    profile: { skills: PersonalSkillsState };
    execution: { events: GameEvent[] };
    createEvent: (params: { type: string; entity: { type: string; id: string; name: string }; details?: Record<string, unknown> }) => GameEvent;
    backfillEventValueTags: () => void;
} & PersonalSkillsSlice;

// Helper: derived total XP for a skill from the harness's event log.
function totalXP(store: ReturnType<typeof makeStore>, skill: string): number {
    return deriveSkillXPMap(store.getState().execution.events).get(skill) ?? 0;
}

function makeStore() {
    return create<TestStore>()((set, get) => {
        const eventSlice = createEventSlice(set as never, get as never) as {
            backfillEventValueTags: () => void;
        };
        return {
            profile: { skills: { registry: [], legacyArchived: false } },
            execution: { events: [] as GameEvent[] },
            // Stub createEvent — mirrors production contract (returns the event).
            createEvent: (params) => {
                const event: GameEvent = {
                    id: 'evt-' + Math.random().toString(36).slice(2, 11),
                    type: params.type as GameEvent['type'],
                    timestamp: new Date().toISOString(),
                    entity: params.entity as GameEvent['entity'],
                    details: params.details ?? {},
                    relations: {
                        causes: [],
                        causedBy: [],
                        subevents: [],
                        parentEvent: null,
                        before: [],
                        after: [],
                        concurrent: [],
                    },
                    analysis: null,
                };
                set((state) => ({ execution: { ...state.execution, events: [...state.execution.events, event] } }));
                return event;
            },
            backfillEventValueTags: eventSlice.backfillEventValueTags,
            ...createPersonalSkillsSlice(set as never, get as never),
        };
    });
}

describe('personal-skills-slice', () => {
    // The valueTag-missing warn fires for any pre-existing test that adds an
    // untagged skill. Silence at file scope so unrelated tests stay pristine;
    // the "warns when missing" test reuses this spy to assert the call.
    let warnSpy: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
        warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    });
    afterEach(() => {
        warnSpy.mockRestore();
    });

    describe('addSkillXP', () => {
        it('creates a new registry entry when skill is not yet present', () => {
            const store = makeStore();
            store.getState().addSkillXP!('Systems Thinking', 10, { taskId: 't1' });
            const reg = store.getState().profile.skills.registry;
            expect(reg).toHaveLength(1);
            expect(reg[0]).toMatchObject({ name: 'Systems Thinking' });
            expect(reg[0].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
            // XP is derived from events now, not stored on the entry.
            expect(totalXP(store, 'Systems Thinking')).toBe(10);
        });

        it('credits existing skill without creating a duplicate', () => {
            const store = makeStore();
            store.getState().addSkillXP!('Visual Craft', 5, { taskId: 't1' });
            store.getState().addSkillXP!('Visual Craft', 7, { taskId: 't2' });
            const reg = store.getState().profile.skills.registry;
            expect(reg).toHaveLength(1);
            expect(totalXP(store, 'Visual Craft')).toBe(12);
        });

        it('no-ops when registry is at the 12-skill cap and skill is new', () => {
            const store = makeStore();
            // seed 12 skills
            for (let i = 0; i < 12; i++) {
                store.getState().addSkillXP!(`Skill ${i}`, 1, { taskId: `t${i}` });
            }
            const before = store.getState().profile.skills.registry.length;
            store.getState().addSkillXP!('Thirteenth', 5, { taskId: 't13' });
            const after = store.getState().profile.skills.registry.length;
            expect(before).toBe(12);
            expect(after).toBe(12);
        });

        it('still credits at-cap when skill already in registry', () => {
            const store = makeStore();
            for (let i = 0; i < 12; i++) {
                store.getState().addSkillXP!(`Skill ${i}`, 1, { taskId: `t${i}` });
            }
            store.getState().addSkillXP!('Skill 0', 9, { taskId: 'tx' });
            expect(totalXP(store, 'Skill 0')).toBe(10);
        });

        it('emits skill.xp.v2 event for each credit', () => {
            const store = makeStore();
            store.getState().addSkillXP!('Reaching Out', 3, { taskId: 't1', questId: 'q1' });
            const events = store.getState().execution.events;
            const last = events[events.length - 1];
            expect(last.type).toBe('skill.xp.v2');
            expect(last.details).toMatchObject({ skill: 'Reaching Out', xp: 3, questId: 'q1' });
        });

        it('ignores non-positive XP and empty skill name', () => {
            const store = makeStore();
            store.getState().addSkillXP!('', 5, { taskId: 't1' });
            store.getState().addSkillXP!('Foo', 0, { taskId: 't1' });
            store.getState().addSkillXP!('Foo', -3, { taskId: 't1' });
            expect(store.getState().profile.skills.registry).toHaveLength(0);
        });

        it('propagates entry.valueTag as details.value on the emitted event', () => {
            const store = makeStore();
            // Pre-seed registry with a tagged entry to isolate the propagation logic.
            store.setState({
                profile: {
                    skills: {
                        registry: [
                            {
                                name: 'Systems Thinking',
                                createdAt: new Date().toISOString(),
                                valueTag: 'career',
                            },
                        ],
                        legacyArchived: false,
                    },
                },
            });
            store.getState().addSkillXP!('Systems Thinking', 5, { taskId: 't1' });
            const events = store.getState().execution.events;
            const last = events[events.length - 1];
            expect(last.details).toMatchObject({
                skill: 'Systems Thinking',
                value: 'career',
                xp: 5,
            });
        });

        it('omits details.value and warns when entry has no valueTag', () => {
            const store = makeStore();
            // No valueTag means addSkillXP creates an untagged entry, then emits.
            store.getState().addSkillXP!('Untagged Skill', 1, { taskId: 't1' });
            const events = store.getState().execution.events;
            const last = events[events.length - 1];
            const details = last.details as { value?: string };
            expect(details.value).toBeUndefined();
            expect(warnSpy).toHaveBeenCalledWith(
                expect.stringContaining('Untagged Skill'),
            );
        });

        it('warns only once per untagged skill name even across repeated credits', () => {
            const store = makeStore();
            // The classifier returns undefined for "Untagged Drift", so every
            // credit re-checks; the per-slice Set should suppress repeats.
            store.getState().addSkillXP!('Untagged Drift', 1, { taskId: 't1' });
            store.getState().addSkillXP!('Untagged Drift', 1, { taskId: 't2' });
            store.getState().addSkillXP!('Untagged Drift', 1, { taskId: 't3' });
            const warnsForThisSkill = warnSpy.mock.calls.filter((args: unknown[]) =>
                String(args[0]).includes('Untagged Drift'),
            );
            expect(warnsForThisSkill).toHaveLength(1);
        });
    });

    describe('mergeSkills', () => {
        it('transfers source derived XP into target via an event, removes source', () => {
            const store = makeStore();
            store.getState().addSkillXP!('A', 5, { taskId: 't1' });
            store.getState().addSkillXP!('B', 7, { taskId: 't2' });
            const beforeB = store.getState().profile.skills.registry.find((s) => s.name === 'B')!;
            store.getState().mergeSkills!('A', 'B');
            const reg = store.getState().profile.skills.registry;
            expect(reg).toHaveLength(1);
            expect(reg[0]).toMatchObject({ name: 'B' });
            expect(reg[0].createdAt).toBe(beforeB.createdAt);
            // B's derived total now includes A's transferred XP (7 + 5).
            expect(totalXP(store, 'B')).toBe(12);
        });

        it('is a no-op when source or target missing', () => {
            const store = makeStore();
            store.getState().addSkillXP!('A', 5, { taskId: 't1' });
            store.getState().mergeSkills!('A', 'NotInRegistry');
            expect(store.getState().profile.skills.registry).toHaveLength(1);
        });
    });

    describe('renameSkill', () => {
        it('changes the name in place and rewrites historical events', () => {
            const store = makeStore();
            store.getState().addSkillXP!('Old', 5, { taskId: 't1' });
            store.getState().renameSkill!('Old', 'New');
            expect(store.getState().profile.skills.registry[0].name).toBe('New');
            // Derived XP follows the rename (events rewritten oldName→newName).
            expect(totalXP(store, 'New')).toBe(5);
            expect(totalXP(store, 'Old')).toBe(0);
        });

        it('rejects rename to a colliding existing name', () => {
            const store = makeStore();
            store.getState().addSkillXP!('A', 5, { taskId: 't1' });
            store.getState().addSkillXP!('B', 7, { taskId: 't2' });
            store.getState().renameSkill!('A', 'B');
            const reg = store.getState().profile.skills.registry;
            expect(reg).toHaveLength(2);
            expect(reg.find((s) => s.name === 'A')).toBeDefined();
        });
    });

    describe('removeSkill', () => {
        it('drops the entry', () => {
            const store = makeStore();
            store.getState().addSkillXP!('A', 5, { taskId: 't1' });
            store.getState().removeSkill!('A');
            expect(store.getState().profile.skills.registry).toHaveLength(0);
        });
    });

    describe('resetRegistry', () => {
        it('empties the registry', () => {
            const store = makeStore();
            store.getState().addSkillXP!('A', 5, { taskId: 't1' });
            store.getState().resetRegistry!();
            expect(store.getState().profile.skills.registry).toHaveLength(0);
        });
    });

    describe('ensureSkill', () => {
        it('returns true when below cap', () => {
            const store = makeStore();
            expect(store.getState().ensureSkill!('Foo')).toBe(true);
        });

        it('returns false when at cap', () => {
            const store = makeStore();
            for (let i = 0; i < 12; i++) {
                store.getState().addSkillXP!(`Skill ${i}`, 1, { taskId: `t${i}` });
            }
            expect(store.getState().ensureSkill!('Thirteenth')).toBe(false);
        });

        it('classifies the new entry into a valueTag at creation time', () => {
            const store = makeStore();
            store.getState().ensureSkill!('Systems Thinking');
            const entry = store
                .getState()
                .profile.skills.registry.find((s) => s.name === 'Systems Thinking');
            expect(entry?.valueTag).toBe('career');
        });

        it('leaves valueTag undefined when the classifier cannot match the name', () => {
            const store = makeStore();
            store.getState().ensureSkill!('Totally Made Up Thing');
            const entry = store
                .getState()
                .profile.skills.registry.find((s) => s.name === 'Totally Made Up Thing');
            expect(entry).toBeDefined();
            expect(entry?.valueTag).toBeUndefined();
        });

        it('does not overwrite an existing entry valueTag when called again', () => {
            const store = makeStore();
            store.getState().ensureSkill!('Systems Thinking');
            // Manually mutate the entry to simulate an already-tagged registry
            store.setState({
                profile: {
                    skills: {
                        registry: store
                            .getState()
                            .profile.skills.registry.map((s) =>
                                s.name === 'Systems Thinking'
                                    ? { ...s, valueTag: 'curiosity' as const }
                                    : s,
                            ),
                        legacyArchived: false,
                    },
                },
            });
            store.getState().ensureSkill!('Systems Thinking');
            const entry = store
                .getState()
                .profile.skills.registry.find((s) => s.name === 'Systems Thinking');
            expect(entry?.valueTag).toBe('curiosity');
        });
    });

    describe('addSkillXP classify-at-creation', () => {
        it('tags a newly-created entry via the classifier and emits details.value', () => {
            const store = makeStore();
            store
                .getState()
                .addSkillXP!('Personal Finance', 5, { taskId: 't1', questId: 'q1' });
            const entry = store
                .getState()
                .profile.skills.registry.find((s) => s.name === 'Personal Finance');
            expect(entry?.valueTag).toBe('finance');

            const last = store.getState().execution.events.at(-1)!;
            expect(last.details).toMatchObject({
                skill: 'Personal Finance',
                value: 'finance',
                xp: 5,
            });
        });
    });

    describe('markBackfillDone', () => {
        it('flips legacyArchived to true', () => {
            const store = makeStore();
            expect(store.getState().profile.skills.legacyArchived).toBe(false);
            store.getState().markBackfillDone!();
            expect(store.getState().profile.skills.legacyArchived).toBe(true);
        });
    });

    describe('backfillValueTags', () => {
        it('fills valueTag on untagged entries using the classifier', () => {
            const store = makeStore();
            store.setState({
                profile: {
                    skills: {
                        registry: [
                            { name: 'Systems Thinking', createdAt: '2026-01-01T00:00:00Z' },
                            { name: 'Personal Finance', createdAt: '2026-01-02T00:00:00Z' },
                            { name: 'Totally Made Up', createdAt: '2026-01-03T00:00:00Z' },
                        ],
                        legacyArchived: false,
                    },
                },
            });
            store.getState().backfillValueTags!();
            const reg = store.getState().profile.skills.registry;
            expect(reg.find((s) => s.name === 'Systems Thinking')?.valueTag).toBe('career');
            expect(reg.find((s) => s.name === 'Personal Finance')?.valueTag).toBe('finance');
            // Unmatched names stay untagged — read-time fallback will catch them.
            expect(reg.find((s) => s.name === 'Totally Made Up')?.valueTag).toBeUndefined();
        });

        it('leaves already-tagged entries untouched', () => {
            const store = makeStore();
            store.setState({
                profile: {
                    skills: {
                        registry: [
                            {
                                name: 'Communication',
                                createdAt: '2026-01-01T00:00:00Z',
                                valueTag: 'career',
                            },
                        ],
                        legacyArchived: false,
                    },
                },
            });
            store.getState().backfillValueTags!();
            const entry = store.getState().profile.skills.registry[0];
            expect(entry.valueTag).toBe('career');
        });

        it('sets valueTagsBackfillVersion to current after running', () => {
            const store = makeStore();
            expect(store.getState().profile.skills.valueTagsBackfillVersion).toBeFalsy();
            store.getState().backfillValueTags!();
            expect(store.getState().profile.skills.valueTagsBackfillVersion).toBe(
                CURRENT_VALUE_TAGS_BACKFILL_VERSION,
            );
        });

        it('is idempotent: second call no-ops when version is current', () => {
            const store = makeStore();
            store.setState({
                profile: {
                    skills: {
                        registry: [
                            { name: 'Systems Thinking', createdAt: '2026-01-01T00:00:00Z' },
                        ],
                        legacyArchived: false,
                        valueTagsBackfillVersion: CURRENT_VALUE_TAGS_BACKFILL_VERSION,
                    },
                },
            });
            store.getState().backfillValueTags!();
            const entry = store.getState().profile.skills.registry[0];
            // Did not classify because version was already current.
            expect(entry.valueTag).toBeUndefined();
        });
    });

    describe('backfillEventValueTags', () => {
        function seedEvent(overrides: Partial<GameEvent> & { details?: Record<string, unknown> }): GameEvent {
            return {
                id: 'evt-' + Math.random().toString(36).slice(2, 11),
                type: 'skill.xp.v2',
                timestamp: '2026-01-01T00:00:00Z',
                entity: { type: 'task', id: 't1', name: '' },
                details: {},
                relations: {
                    causes: [],
                    causedBy: [],
                    subevents: [],
                    parentEvent: null,
                    before: [],
                    after: [],
                    concurrent: [],
                },
                analysis: null,
                ...overrides,
            } as GameEvent;
        }

        it('re-resolves details.value off the registry for skill.xp.v2 events without a value', () => {
            const store = makeStore();
            store.setState({
                profile: {
                    skills: {
                        registry: [
                            { name: 'job outreach', createdAt: '2026-01-01T00:00:00Z', valueTag: 'career' },
                        ],
                        legacyArchived: false,
                    },
                },
                execution: {
                    events: [
                        seedEvent({ details: { skill: 'job outreach', xp: 3 } }),
                    ],
                },
            });
            store.getState().backfillEventValueTags();
            const ev = store.getState().execution.events[0];
            expect((ev.details as { value?: string }).value).toBe('career');
        });

        it('leaves details.value unchanged when the skill is not in the registry', () => {
            const store = makeStore();
            store.setState({
                profile: { skills: { registry: [], legacyArchived: false } },
                execution: {
                    events: [
                        seedEvent({ details: { skill: 'mystery skill', xp: 3 } }),
                    ],
                },
            });
            store.getState().backfillEventValueTags();
            const ev = store.getState().execution.events[0];
            expect((ev.details as { value?: string }).value).toBeUndefined();
        });

        it('leaves details.value unchanged when registry entry has no valueTag', () => {
            const store = makeStore();
            store.setState({
                profile: {
                    skills: {
                        registry: [
                            { name: 'untagged thing', createdAt: '2026-01-01T00:00:00Z' },
                        ],
                        legacyArchived: false,
                    },
                },
                execution: {
                    events: [
                        seedEvent({ details: { skill: 'untagged thing', xp: 1 } }),
                    ],
                },
            });
            store.getState().backfillEventValueTags();
            const ev = store.getState().execution.events[0];
            expect((ev.details as { value?: string }).value).toBeUndefined();
        });

        it('does not touch events of a different type', () => {
            const store = makeStore();
            store.setState({
                profile: {
                    skills: {
                        registry: [
                            { name: 'job outreach', createdAt: '2026-01-01T00:00:00Z', valueTag: 'career' },
                        ],
                        legacyArchived: false,
                    },
                },
                execution: {
                    events: [
                        seedEvent({
                            type: 'task.completed',
                            details: { skill: 'job outreach', xp: 3 },
                        }),
                    ],
                },
            });
            store.getState().backfillEventValueTags();
            const ev = store.getState().execution.events[0];
            expect((ev.details as { value?: string }).value).toBeUndefined();
        });

        it('overwrites a previously-tagged event when the registry now disagrees', () => {
            const store = makeStore();
            store.setState({
                profile: {
                    skills: {
                        registry: [
                            { name: 'community building', createdAt: '2026-01-01T00:00:00Z', valueTag: 'connect' },
                        ],
                        legacyArchived: false,
                    },
                },
                execution: {
                    events: [
                        seedEvent({ details: { skill: 'community building', xp: 4, value: 'career' } }),
                    ],
                },
            });
            store.getState().backfillEventValueTags();
            const ev = store.getState().execution.events[0];
            expect((ev.details as { value?: string }).value).toBe('connect');
        });

        it('is idempotent: second invocation produces no further changes', () => {
            const store = makeStore();
            store.setState({
                profile: {
                    skills: {
                        registry: [
                            { name: 'job outreach', createdAt: '2026-01-01T00:00:00Z', valueTag: 'career' },
                        ],
                        legacyArchived: false,
                    },
                },
                execution: {
                    events: [
                        seedEvent({ details: { skill: 'job outreach', xp: 3 } }),
                    ],
                },
            });
            store.getState().backfillEventValueTags();
            const firstRef = store.getState().execution.events;
            store.getState().backfillEventValueTags();
            const secondRef = store.getState().execution.events;
            expect(secondRef).toBe(firstRef);
            expect((secondRef[0].details as { value?: string }).value).toBe('career');
        });

        it('post-hydrate gate: skills+events backfills run once, then version blocks reruns', () => {
            const store = makeStore();
            store.setState({
                profile: {
                    skills: {
                        registry: [
                            { name: 'Systems Thinking', createdAt: '2026-01-01T00:00:00Z' },
                        ],
                        legacyArchived: false,
                    },
                },
                execution: {
                    events: [
                        seedEvent({ details: { skill: 'Systems Thinking', xp: 2 } }),
                    ],
                },
            });
            const priorVersion = store.getState().profile.skills.valueTagsBackfillVersion ?? 0;
            if (priorVersion < CURRENT_VALUE_TAGS_BACKFILL_VERSION) {
                store.getState().backfillValueTags!();
                store.getState().backfillEventValueTags();
            }
            expect(store.getState().profile.skills.valueTagsBackfillVersion).toBe(
                CURRENT_VALUE_TAGS_BACKFILL_VERSION,
            );
            expect(
                (store.getState().execution.events[0].details as { value?: string }).value,
            ).toBe('career');

            store.setState({
                profile: {
                    skills: {
                        ...store.getState().profile.skills,
                        registry: store
                            .getState()
                            .profile.skills.registry.map((s) =>
                                s.name === 'Systems Thinking'
                                    ? { ...s, valueTag: 'connect' as const }
                                    : s,
                            ),
                    },
                },
            });
            const reRunVersion = store.getState().profile.skills.valueTagsBackfillVersion ?? 0;
            if (reRunVersion < CURRENT_VALUE_TAGS_BACKFILL_VERSION) {
                store.getState().backfillValueTags!();
                store.getState().backfillEventValueTags();
            }
            expect(
                (store.getState().execution.events[0].details as { value?: string }).value,
            ).toBe('career');
        });
    });
});
