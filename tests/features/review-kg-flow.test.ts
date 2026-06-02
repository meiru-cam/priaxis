/**
 * Plan 3, Task 1: Review → KG flow store tests
 *
 * Tests:
 *  - Journal store: daily entry creation, weekly review creation, draft-to-entry conversion
 *  - Journal store: orchestration cycle triggering
 *  - KG store: addNode, type filtering, confirmNode flow
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks — must be declared before any store imports
// ---------------------------------------------------------------------------

const mockRunOrchestrationCycle = vi.fn();

vi.mock('../../src/stores/game-store', () => ({
    useGameStore: {
        getState: () => ({
            runOrchestrationCycle: mockRunOrchestrationCycle,
        }),
    },
}));

// In-memory storage adapter for persist middleware
const memoryStore = new Map<string, string>();

vi.mock('../../src/lib/storage', () => ({
    createStorageAdapter: () => ({
        getItem: (key: string) => memoryStore.get(key) ?? null,
        setItem: (key: string, value: string) => { memoryStore.set(key, value); },
        removeItem: (key: string) => { memoryStore.delete(key); },
    }),
}));

// ---------------------------------------------------------------------------
// Import stores AFTER mocks are set up
// ---------------------------------------------------------------------------

import { useJournalStore } from '../../src/stores/journal-store';
import { useKGStore } from '../../src/stores/kg-store';
import type { WeeklyReview, DailySuccessEntry } from '../../src/types/journal';
import type { DailyReviewDraft, WeeklyReviewDraft } from '../../src/types/review-draft';
import type { KGNode } from '../../src/lib/kg/types';

// ---------------------------------------------------------------------------
// Reset helpers
// ---------------------------------------------------------------------------

const journalInitialState = {
    reviews: { day: [], week: [], month: [], quarter: [], year: [] },
    reports: { day: [], week: [], month: [], quarter: [], year: [] },
    legacyWeeklyReviews: [],
    reviewDrafts: [],
};

const kgInitialState = {
    nodes: [],
    edges: [],
    lastSynthesis: null,
    synthesisCadence: 'weekly' as const,
};

function resetJournal() {
    useJournalStore.setState(journalInitialState);
}

function resetKG() {
    useKGStore.setState(kgInitialState);
}

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

function makeWeeklyReview(overrides: Partial<WeeklyReview> = {}): WeeklyReview {
    return {
        id: 'wr-001',
        weekStartDate: '2026-03-30',
        weekEndDate: '2026-04-05',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        stats: {
            tasksCompleted: 10,
            tasksCreated: 12,
            completionRate: 0.83,
            focusTimeMinutes: 300,
            pomodoroSessions: 6,
        },
        highlights: ['Shipped auth feature'],
        challenges: ['Struggled with time estimation'],
        learnings: ['Break tasks into smaller chunks'],
        gratitude: ['Great team sync'],
        nextWeekGoals: ['Deploy to staging'],
        nextWeekFocus: 'Infrastructure',
        overallSatisfaction: 4,
        energyLevel: 'high',
        mood: 'good',
        ...overrides,
    };
}

function makeDailyEntry(overrides: Partial<DailySuccessEntry> = {}): DailySuccessEntry {
    return {
        id: 'de-001',
        date: '2026-04-07',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        successes: [
            { content: 'Finished the login flow', category: 'work' },
            { content: 'Exercised for 30 minutes', category: 'health' },
        ],
        gratitude: ['Sunny weather', 'Good coffee'],
        affirmation: 'I am making steady progress',
        mood: 'great',
        energyLevel: 'high',
        ...overrides,
    };
}

function makeKGNode(overrides: Partial<KGNode> = {}): KGNode {
    const now = new Date().toISOString();
    return {
        id: 'node-001',
        type: 'value',
        label: 'Deep Work',
        description: 'User consistently blocks long focus periods',
        confidence: 0.85,
        status: 'proposed',
        source: 'inferred',
        linkedEntities: [],
        tags: ['focus', 'productivity'],
        createdAt: now,
        updatedAt: now,
        ...overrides,
    };
}

// ---------------------------------------------------------------------------
// Daily entry creation
// ---------------------------------------------------------------------------

describe('Daily entry creation', () => {
    beforeEach(() => {
        resetJournal();
        mockRunOrchestrationCycle.mockClear();
    });

    it('addDailyEntry stores entry in dailySuccessJournal', () => {
        const entry = makeDailyEntry();
        useJournalStore.getState().addDailyEntry(entry);

        const journal = useJournalStore.getState().reviews.day;
        expect(journal).toHaveLength(1);
        expect(journal[0].id).toBe('de-001');
    });

    it('addDailyEntry preserves all required fields', () => {
        const entry = makeDailyEntry();
        useJournalStore.getState().addDailyEntry(entry);

        const stored = useJournalStore.getState().reviews.day[0];
        expect(stored.dateKey).toBe('2026-04-07');
        expect(stored.mood).toBe('great');
        expect(stored.energyLevel).toBe('high');
        expect(stored.affirmation).toBe('I am making steady progress');
        expect(stored.gratitude).toEqual(['Sunny weather', 'Good coffee']);
    });

    it('addDailyEntry stores successes with correct content and category', () => {
        const entry = makeDailyEntry();
        useJournalStore.getState().addDailyEntry(entry);

        const stored = useJournalStore.getState().reviews.day[0];
        expect(stored.successes).toHaveLength(2);
        expect(stored.successes[0].content).toBe('Finished the login flow');
        expect(stored.successes[0].category).toBe('work');
        expect(stored.successes[1].category).toBe('health');
    });

    it('addDailyEntry prepends new entries (most recent first)', () => {
        const entry1 = makeDailyEntry({ id: 'de-first', date: '2026-04-06' });
        const entry2 = makeDailyEntry({ id: 'de-second', date: '2026-04-07' });

        useJournalStore.getState().addDailyEntry(entry1);
        useJournalStore.getState().addDailyEntry(entry2);

        const journal = useJournalStore.getState().reviews.day;
        expect(journal[0].id).toBe('de-second');
        expect(journal[1].id).toBe('de-first');
    });

    it('getDailyEntryByDate retrieves entry by date string', () => {
        const entry = makeDailyEntry({ date: '2026-04-07' });
        useJournalStore.getState().addDailyEntry(entry);

        const found = useJournalStore.getState().getDailyEntryByDate('2026-04-07');
        expect(found).toBeDefined();
        expect(found?.id).toBe('de-001');
    });

    it('getDailyEntryByDate returns undefined for non-existent date', () => {
        const found = useJournalStore.getState().getDailyEntryByDate('2099-01-01');
        expect(found).toBeUndefined();
    });

    it('getDailyEntryByDate strips time component from ISO datetime strings', () => {
        const entry = makeDailyEntry({ date: '2026-04-07T10:00:00.000Z' });
        useJournalStore.getState().addDailyEntry(entry);

        const found = useJournalStore.getState().getDailyEntryByDate('2026-04-07T00:00:00.000Z');
        expect(found).toBeDefined();
    });
});

// ---------------------------------------------------------------------------
// Draft-to-entry conversion
// ---------------------------------------------------------------------------

describe('Draft-to-entry conversion', () => {
    beforeEach(() => {
        resetJournal();
        mockRunOrchestrationCycle.mockClear();
    });

    it('saveDraftAsEntry on daily draft creates a dailySuccessJournal entry', () => {
        const draft: DailyReviewDraft = {
            ...makeDailyEntry({ id: 'draft-d-001', date: '2026-04-08' }),
            isDraft: true,
            aiGenerated: true,
            draftStatus: 'pending',
            rawInput: {} as never,
            aiOutput: {} as never,
            analyticalReview: {
                whatGotDone: 'Fixed bugs',
                whatWentWell: 'Good focus',
                whatDidntGoWell: 'Slow CI',
                tomorrowFocus: 'Ship the feature',
            },
            workPatterns: {
                timeDistribution: {},
                sprintAnalysis: { longestSprintMinutes: 90, averageSprintMinutes: 60, bestSprintTimeOfDay: '10am', totalSprints: 4 },
                peakProductivityWindow: '9am-1pm',
                distractionPatterns: 'Email',
                comparisonToAverage: 'Above average',
            },
        };

        useJournalStore.getState().addReviewDraft(draft);
        useJournalStore.getState().saveDraftAsEntry('draft-d-001', { affirmation: 'I did great!' });

        const journal = useJournalStore.getState().reviews.day;
        expect(journal).toHaveLength(1);
        expect(journal[0].dateKey).toBe('2026-04-08');
    });

    it('saveDraftAsEntry on daily draft applies user edits', () => {
        const draft: DailyReviewDraft = {
            ...makeDailyEntry({ id: 'draft-d-002', date: '2026-04-08' }),
            isDraft: true,
            aiGenerated: true,
            draftStatus: 'pending',
            rawInput: {} as never,
            aiOutput: {} as never,
            analyticalReview: { whatGotDone: '', whatWentWell: '', whatDidntGoWell: '', tomorrowFocus: '' },
            workPatterns: {
                timeDistribution: {},
                sprintAnalysis: { longestSprintMinutes: 60, averageSprintMinutes: 45, bestSprintTimeOfDay: '9am', totalSprints: 3 },
                peakProductivityWindow: '9am-12pm',
                distractionPatterns: 'Social media',
                comparisonToAverage: 'Average',
            },
        };

        useJournalStore.getState().addReviewDraft(draft);
        useJournalStore.getState().saveDraftAsEntry('draft-d-002', { affirmation: 'Edited affirmation' });

        const journal = useJournalStore.getState().reviews.day;
        expect(journal[0].affirmation).toBe('Edited affirmation');
    });

    it('saveDraftAsEntry on daily draft marks draft as saved in reviewDrafts', () => {
        const draft: DailyReviewDraft = {
            ...makeDailyEntry({ id: 'draft-d-003', date: '2026-04-08' }),
            isDraft: true,
            aiGenerated: true,
            draftStatus: 'pending',
            rawInput: {} as never,
            aiOutput: {} as never,
            analyticalReview: { whatGotDone: '', whatWentWell: '', whatDidntGoWell: '', tomorrowFocus: '' },
            workPatterns: {
                timeDistribution: {},
                sprintAnalysis: { longestSprintMinutes: 60, averageSprintMinutes: 45, bestSprintTimeOfDay: '9am', totalSprints: 3 },
                peakProductivityWindow: '9am-12pm',
                distractionPatterns: 'None',
                comparisonToAverage: 'Average',
            },
        };

        useJournalStore.getState().addReviewDraft(draft);
        useJournalStore.getState().saveDraftAsEntry('draft-d-003', {});

        const drafts = useJournalStore.getState().reviewDrafts;
        const savedDraft = drafts.find((d) => d.id === 'draft-d-003');
        expect(savedDraft?.draftStatus).toBe('saved');
        expect(savedDraft?.isDraft).toBe(false);
    });

    it('saveDraftAsEntry on weekly draft marks the draft saved but does NOT write a legacy weekly entry', () => {
        // The weekly side of the journal store was removed in T17. Weekly
        // drafts are still acknowledged so the SSE queue can be cleared, but
        // they no longer roundtrip into `legacyWeeklyReviews`.
        const draft: WeeklyReviewDraft = {
            ...makeWeeklyReview({ id: 'draft-w-001', weekStartDate: '2026-03-30' }),
            type: 'weekly',
            date: '2026-03-30',
            isDraft: true,
            aiGenerated: true,
            draftStatus: 'pending',
            rawInput: {} as never,
            aiOutput: {} as never,
            weeklyAnalysis: {
                dayByDayComparison: 'Steady',
                optimalDayStructure: 'Focus mornings',
                goalAlignmentScore: 0.8,
                goalAlignmentDetails: 'Good alignment',
                weekOverWeekTrend: 'Improving',
                underinvestedItems: [],
                overinvestedItems: [],
                energyMoodTrends: 'Stable',
            },
            workPatterns: {
                timeDistribution: {},
                sprintAnalysis: { longestSprintMinutes: 120, averageSprintMinutes: 90, bestSprintTimeOfDay: '10am', totalSprints: 10 },
                peakProductivityWindow: '9am-1pm',
                distractionPatterns: 'Meetings',
                comparisonToAverage: 'Above average',
            },
        };

        useJournalStore.getState().addReviewDraft(draft);
        useJournalStore.getState().saveDraftAsEntry('draft-w-001', {});

        expect(useJournalStore.getState().legacyWeeklyReviews).toHaveLength(0);

        const savedDraft = useJournalStore.getState().reviewDrafts.find((d) => d.id === 'draft-w-001');
        expect(savedDraft?.draftStatus).toBe('saved');
        expect(savedDraft?.isDraft).toBe(false);
    });

    it('saveDraftAsEntry on non-existent draft id is a no-op', () => {
        const before = useJournalStore.getState().reviews.day.length;
        useJournalStore.getState().saveDraftAsEntry('nonexistent-id', {});
        const after = useJournalStore.getState().reviews.day.length;
        expect(after).toBe(before);
    });

    it('dismissDraft marks draft status as reviewed without creating an entry', () => {
        const draft: DailyReviewDraft = {
            ...makeDailyEntry({ id: 'draft-dismiss', date: '2026-04-08' }),
            isDraft: true,
            aiGenerated: true,
            draftStatus: 'pending',
            rawInput: {} as never,
            aiOutput: {} as never,
            analyticalReview: { whatGotDone: '', whatWentWell: '', whatDidntGoWell: '', tomorrowFocus: '' },
            workPatterns: {
                timeDistribution: {},
                sprintAnalysis: { longestSprintMinutes: 60, averageSprintMinutes: 45, bestSprintTimeOfDay: '9am', totalSprints: 3 },
                peakProductivityWindow: '9am-12pm',
                distractionPatterns: 'None',
                comparisonToAverage: 'Average',
            },
        };

        useJournalStore.getState().addReviewDraft(draft);
        useJournalStore.getState().dismissDraft('draft-dismiss');

        const drafts = useJournalStore.getState().reviewDrafts;
        const dismissed = drafts.find((d) => d.id === 'draft-dismiss');
        expect(dismissed?.draftStatus).toBe('reviewed');

        // No actual entry should have been created
        expect(useJournalStore.getState().reviews.day).toHaveLength(0);
    });
});

// ---------------------------------------------------------------------------
// KG store — addNode and type filtering
// ---------------------------------------------------------------------------

describe('KG store — addNode and type filtering', () => {
    beforeEach(() => {
        resetKG();
    });

    it('addNode stores a node in the nodes array', () => {
        const node = makeKGNode();
        useKGStore.getState().addNode(node);

        expect(useKGStore.getState().nodes).toHaveLength(1);
        expect(useKGStore.getState().nodes[0].id).toBe('node-001');
    });

    it('addNode preserves all node fields', () => {
        const node = makeKGNode({
            id: 'node-full',
            type: 'belief',
            label: 'Hard work pays off',
            description: 'User consistently references hard work in journal',
            confidence: 0.9,
            status: 'proposed',
            source: 'inferred',
            linkedEntities: ['quest-001'],
            tags: ['mindset', 'growth'],
        });

        useKGStore.getState().addNode(node);

        const stored = useKGStore.getState().nodes[0];
        expect(stored.type).toBe('belief');
        expect(stored.label).toBe('Hard work pays off');
        expect(stored.confidence).toBe(0.9);
        expect(stored.linkedEntities).toEqual(['quest-001']);
        expect(stored.tags).toEqual(['mindset', 'growth']);
    });

    it('addNode does not add duplicate nodes with the same id', () => {
        const node = makeKGNode({ id: 'node-dup' });
        useKGStore.getState().addNode(node);
        useKGStore.getState().addNode({ ...node, label: 'Duplicate attempt' });

        expect(useKGStore.getState().nodes).toHaveLength(1);
        expect(useKGStore.getState().nodes[0].label).toBe('Deep Work');
    });

    it('multiple nodes with different ids are all stored', () => {
        useKGStore.getState().addNode(makeKGNode({ id: 'n1', type: 'value', label: 'Integrity' }));
        useKGStore.getState().addNode(makeKGNode({ id: 'n2', type: 'belief', label: 'Growth mindset' }));
        useKGStore.getState().addNode(makeKGNode({ id: 'n3', type: 'pattern', label: 'Late nights' }));

        expect(useKGStore.getState().nodes).toHaveLength(3);
    });

    it('nodes can be filtered by type', () => {
        useKGStore.getState().addNode(makeKGNode({ id: 'v1', type: 'value', label: 'Integrity' }));
        useKGStore.getState().addNode(makeKGNode({ id: 'v2', type: 'value', label: 'Excellence' }));
        useKGStore.getState().addNode(makeKGNode({ id: 'b1', type: 'belief', label: 'Consistency wins' }));
        useKGStore.getState().addNode(makeKGNode({ id: 'p1', type: 'pattern', label: 'Morning energy peak' }));

        const values = useKGStore.getState().nodes.filter((n) => n.type === 'value');
        const beliefs = useKGStore.getState().nodes.filter((n) => n.type === 'belief');
        const patterns = useKGStore.getState().nodes.filter((n) => n.type === 'pattern');

        expect(values).toHaveLength(2);
        expect(beliefs).toHaveLength(1);
        expect(patterns).toHaveLength(1);
    });

    it('filtering by type returns empty array when no nodes of that type exist', () => {
        useKGStore.getState().addNode(makeKGNode({ id: 'v1', type: 'value' }));

        const goals = useKGStore.getState().nodes.filter((n) => n.type === 'goal');
        expect(goals).toHaveLength(0);
    });

    it('bulkAddNodes adds multiple nodes at once', () => {
        const nodes: KGNode[] = [
            makeKGNode({ id: 'bulk-1', type: 'value', label: 'A' }),
            makeKGNode({ id: 'bulk-2', type: 'belief', label: 'B' }),
            makeKGNode({ id: 'bulk-3', type: 'skill', label: 'C' }),
        ];

        useKGStore.getState().bulkAddNodes(nodes);
        expect(useKGStore.getState().nodes).toHaveLength(3);
    });

    it('bulkAddNodes skips nodes with duplicate ids', () => {
        useKGStore.getState().addNode(makeKGNode({ id: 'existing', label: 'Original' }));

        useKGStore.getState().bulkAddNodes([
            makeKGNode({ id: 'existing', label: 'Should be skipped' }),
            makeKGNode({ id: 'new-one', label: 'Should be added' }),
        ]);

        expect(useKGStore.getState().nodes).toHaveLength(2);
        const original = useKGStore.getState().nodes.find((n) => n.id === 'existing');
        expect(original?.label).toBe('Original');
    });
});

// ---------------------------------------------------------------------------
// KG node confirmation flow
// ---------------------------------------------------------------------------

describe('KG node confirmation flow', () => {
    beforeEach(() => {
        resetKG();
    });

    it('newly added node has status "proposed"', () => {
        const node = makeKGNode({ id: 'conf-001', status: 'proposed' });
        useKGStore.getState().addNode(node);

        const stored = useKGStore.getState().nodes[0];
        expect(stored.status).toBe('proposed');
    });

    it('confirmNode changes status from "proposed" to "confirmed"', () => {
        useKGStore.getState().addNode(makeKGNode({ id: 'conf-002', status: 'proposed' }));
        useKGStore.getState().confirmNode('conf-002');

        const node = useKGStore.getState().nodes.find((n) => n.id === 'conf-002');
        expect(node?.status).toBe('confirmed');
    });

    it('confirmNode updates updatedAt timestamp', () => {
        const before = new Date().toISOString();
        useKGStore.getState().addNode(makeKGNode({ id: 'conf-003', status: 'proposed' }));
        useKGStore.getState().confirmNode('conf-003');
        const after = new Date().toISOString();

        const node = useKGStore.getState().nodes.find((n) => n.id === 'conf-003');
        expect(node?.updatedAt >= before).toBe(true);
        expect(node?.updatedAt <= after).toBe(true);
    });

    it('rejectNode changes status from "proposed" to "rejected"', () => {
        useKGStore.getState().addNode(makeKGNode({ id: 'rej-001', status: 'proposed' }));
        useKGStore.getState().rejectNode('rej-001');

        const node = useKGStore.getState().nodes.find((n) => n.id === 'rej-001');
        expect(node?.status).toBe('rejected');
    });

    it('editAndConfirm changes status to "confirmed" and applies edits', () => {
        useKGStore.getState().addNode(makeKGNode({ id: 'ea-001', status: 'proposed', label: 'Original Label' }));
        useKGStore.getState().editAndConfirm('ea-001', { label: 'Edited Label', confidence: 0.95 });

        const node = useKGStore.getState().nodes.find((n) => n.id === 'ea-001');
        expect(node?.status).toBe('confirmed');
        expect(node?.label).toBe('Edited Label');
        expect(node?.confidence).toBe(0.95);
    });

    it('confirmed nodes can be filtered separately from proposed nodes', () => {
        useKGStore.getState().addNode(makeKGNode({ id: 'p1', status: 'proposed' }));
        useKGStore.getState().addNode(makeKGNode({ id: 'p2', status: 'proposed', label: 'Second' }));
        useKGStore.getState().addNode(makeKGNode({ id: 'p3', status: 'proposed', label: 'Third' }));

        useKGStore.getState().confirmNode('p1');
        useKGStore.getState().confirmNode('p3');

        const confirmed = useKGStore.getState().nodes.filter((n) => n.status === 'confirmed');
        const proposed = useKGStore.getState().nodes.filter((n) => n.status === 'proposed');

        expect(confirmed).toHaveLength(2);
        expect(proposed).toHaveLength(1);
        expect(proposed[0].id).toBe('p2');
    });

    it('removeNode removes the node from nodes array', () => {
        useKGStore.getState().addNode(makeKGNode({ id: 'rm-001' }));
        useKGStore.getState().removeNode('rm-001');

        expect(useKGStore.getState().nodes).toHaveLength(0);
    });

    it('removeNode also cleans up edges referencing the removed node', () => {
        useKGStore.getState().addNode(makeKGNode({ id: 'src-node' }));
        useKGStore.getState().addNode(makeKGNode({ id: 'tgt-node', label: 'Target' }));
        useKGStore.getState().addEdge({
            id: 'edge-001',
            source: 'src-node',
            target: 'tgt-node',
            type: 'supports',
            weight: 0.7,
            evidence: 'Both reinforce focus',
        });

        expect(useKGStore.getState().edges).toHaveLength(1);

        useKGStore.getState().removeNode('src-node');

        expect(useKGStore.getState().nodes).toHaveLength(1);
        expect(useKGStore.getState().edges).toHaveLength(0);
    });
});

// ---------------------------------------------------------------------------
// Journal store data management
// ---------------------------------------------------------------------------

describe('Journal store data management', () => {
    beforeEach(() => {
        resetJournal();
        mockRunOrchestrationCycle.mockClear();
    });

    it('exportJournalData returns valid JSON containing reviews buckets and legacyWeeklyReviews', () => {
        // legacyWeeklyReviews is still part of the export shape so the bridge
        // wire-compat key keeps publishing v0 data; T17 only removed the
        // in-app write paths.
        useJournalStore.setState({
            legacyWeeklyReviews: [makeWeeklyReview()],
        });
        useJournalStore.getState().addDailyEntry(makeDailyEntry());

        const json = useJournalStore.getState().exportJournalData();
        const parsed = JSON.parse(json);

        expect(parsed).toHaveProperty('reviews');
        expect(parsed).toHaveProperty('reports');
        expect(parsed).toHaveProperty('legacyWeeklyReviews');
        expect(parsed.legacyWeeklyReviews).toHaveLength(1);
        expect(parsed.reviews.day).toHaveLength(1);
    });

    it('resetJournalData clears all entries', () => {
        useJournalStore.setState({
            legacyWeeklyReviews: [makeWeeklyReview()],
        });
        useJournalStore.getState().addDailyEntry(makeDailyEntry());

        useJournalStore.getState().resetJournalData();

        expect(useJournalStore.getState().legacyWeeklyReviews).toHaveLength(0);
        expect(useJournalStore.getState().reviews.day).toHaveLength(0);
    });
});
