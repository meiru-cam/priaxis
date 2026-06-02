import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { flushEvents, flushFromBridgeState } from '../persistence/event-export.js';

const TMP_ROOT = join(tmpdir(), 'event-export-test');
let dir;

function readJsonl(filePath) {
  return readFileSync(filePath, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

beforeEach(() => {
  dir = join(TMP_ROOT, `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(dir, { recursive: true });
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('flushEvents — gameStore events', () => {
  it('writes a JSONL line per event, keyed by day', () => {
    const result = flushEvents(dir, {
      gameStoreEvents: [
        { id: 'evt_1', type: 'task.created', timestamp: '2026-05-15T10:00:00Z', entity: { type: 'task', id: 't1' }, details: { foo: 'bar' } },
        { id: 'evt_2', type: 'task.completed', timestamp: '2026-05-15T18:00:00Z', entity: { type: 'task', id: 't1' }, details: {} },
        { id: 'evt_3', type: 'quest.created', timestamp: '2026-05-14T09:00:00Z', entity: { type: 'quest', id: 'q1' }, details: {} },
      ],
    });

    expect(result.totalAppended).toBe(3);
    expect(result.daysWritten).toBe(2);
    expect(readdirSync(dir).sort()).toEqual(['2026-05-14.jsonl', '2026-05-15.jsonl']);

    const may15 = readJsonl(join(dir, '2026-05-15.jsonl'));
    expect(may15).toHaveLength(2);
    expect(may15[0]).toMatchObject({
      ts: '2026-05-15T10:00:00Z',
      store: 'gameStore',
      type: 'task.created',
      dedupKey: 'evt_1',
    });
  });

  it('is idempotent on repeated flush of the same events', () => {
    const events = [{ id: 'evt_1', type: 'task.created', timestamp: '2026-05-15T10:00:00Z', entity: {}, details: {} }];

    const first = flushEvents(dir, { gameStoreEvents: events });
    const second = flushEvents(dir, { gameStoreEvents: events });

    expect(first.totalAppended).toBe(1);
    expect(second.totalAppended).toBe(0);
    expect(readJsonl(join(dir, '2026-05-15.jsonl'))).toHaveLength(1);
  });

  it('appends only new events on a second flush with mixed old + new', () => {
    flushEvents(dir, {
      gameStoreEvents: [
        { id: 'evt_1', type: 'task.created', timestamp: '2026-05-15T10:00:00Z', entity: {}, details: {} },
      ],
    });
    const result = flushEvents(dir, {
      gameStoreEvents: [
        { id: 'evt_1', type: 'task.created', timestamp: '2026-05-15T10:00:00Z', entity: {}, details: {} }, // dupe
        { id: 'evt_2', type: 'task.completed', timestamp: '2026-05-15T11:00:00Z', entity: {}, details: {} },
      ],
    });

    expect(result.totalAppended).toBe(1);
    expect(readJsonl(join(dir, '2026-05-15.jsonl'))).toHaveLength(2);
  });

  it('skips events with no id or no timestamp', () => {
    const result = flushEvents(dir, {
      gameStoreEvents: [
        { id: 'evt_ok', type: 't', timestamp: '2026-05-15T10:00:00Z', entity: {}, details: {} },
        { type: 't', timestamp: '2026-05-15T10:00:00Z', entity: {}, details: {} }, // no id
        { id: 'evt_no_ts', type: 't', entity: {}, details: {} }, // no ts
        null,
        'not an object',
      ],
    });
    expect(result.totalAppended).toBe(1);
  });
});

describe('flushEvents — taskLogs', () => {
  it('uses a synthesized dedup key for taskLogs (no id field)', () => {
    const logs = [
      { type: 'create', task: { id: 't1', name: 'X' }, timestamp: '2026-05-15T10:00:00Z' },
      { type: 'update', task: { id: 't1', name: 'X' }, timestamp: '2026-05-15T10:00:01Z', details: { field: 'name', old: 'X', new: 'Y' } },
    ];

    const first = flushEvents(dir, { taskLogs: logs });
    const second = flushEvents(dir, { taskLogs: logs });

    expect(first.totalAppended).toBe(2);
    expect(second.totalAppended).toBe(0);

    const written = readJsonl(join(dir, '2026-05-15.jsonl'));
    expect(written[0]).toMatchObject({ store: 'taskLogs', type: 'create' });
    expect(written[0].dedupKey).toBe('tl:create:t1:2026-05-15T10:00:00Z');
  });
});

describe('flushEvents — plannerStore eventStream', () => {
  it('writes planner events with payload + metadata preserved', () => {
    flushEvents(dir, {
      plannerEventStream: [
        {
          id: 'pe_1',
          type: 'task.completed',
          timestamp: '2026-05-15T10:00:00Z',
          entity: { type: 'task', id: 't1', name: 'X' },
          payload: { linkedQuestId: 'q1' },
          metadata: { source: 'user', importance: 'low' },
        },
      ],
    });

    const written = readJsonl(join(dir, '2026-05-15.jsonl'));
    expect(written[0]).toMatchObject({
      store: 'plannerStore',
      type: 'task.completed',
      entity: { type: 'task', id: 't1' },
      payload: { linkedQuestId: 'q1' },
      metadata: { source: 'user' },
    });
  });
});

describe('flushEvents — mixed sources, same day', () => {
  it('writes all three sources into a single day file with distinct store tags', () => {
    flushEvents(dir, {
      gameStoreEvents: [{ id: 'g1', type: 'task.created', timestamp: '2026-05-15T10:00:00Z', entity: {}, details: {} }],
      plannerEventStream: [{ id: 'p1', type: 'task.created', timestamp: '2026-05-15T10:00:00Z', entity: {}, payload: {}, metadata: {} }],
      taskLogs: [{ type: 'create', task: { id: 't1', name: 'X' }, timestamp: '2026-05-15T10:00:00Z' }],
    });

    const written = readJsonl(join(dir, '2026-05-15.jsonl'));
    expect(written).toHaveLength(3);
    expect(new Set(written.map((r) => r.store))).toEqual(new Set(['gameStore', 'plannerStore', 'taskLogs']));
  });
});

// NOTE: RETENTION_DAYS is read at module load. These tests set
// EVENTS_RETENTION_DAYS='180' and use dynamic import so the const
// is re-evaluated. The static sweepOldFiles import is unused for these tests.
describe('sweepOldFiles', () => {
  let sweep;

  beforeEach(async () => {
    process.env.EVENTS_RETENTION_DAYS = '180';
    vi.resetModules();
    ({ sweepOldFiles: sweep } = await import('../persistence/event-export.js'));
  });

  afterEach(() => {
    delete process.env.EVENTS_RETENTION_DAYS;
    vi.resetModules();
  });

  it('deletes day files older than 180 days', () => {
    // Real "now" used by file mtime checks doesn't matter — we use filename day.
    const now = new Date('2026-05-15T00:00:00Z').getTime();
    const oldDay = '2025-10-01.jsonl'; // ~227 days before now → past 180d cutoff
    const recentDay = '2026-03-15.jsonl'; // ~61 days → kept

    writeFileSync(join(dir, oldDay), '{"x":1}\n');
    writeFileSync(join(dir, recentDay), '{"x":1}\n');

    const result = sweep(dir, now);
    expect(result.removed).toBe(1);
    expect(existsSync(join(dir, oldDay))).toBe(false);
    expect(existsSync(join(dir, recentDay))).toBe(true);
  });

  it('ignores files that do not match the YYYY-MM-DD.jsonl pattern', () => {
    writeFileSync(join(dir, 'state-snapshot.json'), '{}');
    writeFileSync(join(dir, 'README.md'), 'hi');
    const result = sweep(dir, Date.now());
    expect(result.removed).toBe(0);
    expect(existsSync(join(dir, 'state-snapshot.json'))).toBe(true);
  });

  it('returns { removed: 0 } when the events dir does not exist', () => {
    const result = sweep(join(dir, 'nonexistent'), Date.now());
    expect(result.removed).toBe(0);
  });

  it('is idempotent — running twice with no new files removes 0 the second time', () => {
    const now = new Date('2026-05-15T00:00:00Z').getTime();
    writeFileSync(join(dir, '2025-10-01.jsonl'), '{"x":1}\n');
    const first = sweep(dir, now);
    const second = sweep(dir, now);
    expect(first.removed).toBe(1);
    expect(second.removed).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// sweepOldFiles — retention env + monthly-subdir layout
// ---------------------------------------------------------------------------
// NOTE: RETENTION_DAYS is read at module load, so each test that needs a
// different value must set process.env.EVENTS_RETENTION_DAYS, call
// vi.resetModules(), then dynamically import event-export.js.

describe('sweepOldFiles — retention opt-in (EVENTS_RETENTION_DAYS unset/0)', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = join(tmpdir(), `sweep-retention-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    mkdirSync(tmpDir, { recursive: true });
    delete process.env.EVENTS_RETENTION_DAYS;
    vi.resetModules();
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.EVENTS_RETENTION_DAYS;
    vi.resetModules();
  });

  it('does NOT delete an ancient monthly file when EVENTS_RETENTION_DAYS is unset', async () => {
    // env unset → retention OFF → never delete
    const { sweepOldFiles: sweep } = await import('../persistence/event-export.js');
    const monthDir = join(tmpDir, '2024-01');
    mkdirSync(monthDir, { recursive: true });
    writeFileSync(join(monthDir, '01.jsonl'), '{"x":1}\n');

    const result = sweep(tmpDir);
    expect(result).toEqual({ removed: 0 });
    expect(existsSync(join(monthDir, '01.jsonl'))).toBe(true);
  });

  it('does NOT delete an ancient monthly file when EVENTS_RETENTION_DAYS=0', async () => {
    process.env.EVENTS_RETENTION_DAYS = '0';
    vi.resetModules();
    const { sweepOldFiles: sweep } = await import('../persistence/event-export.js');
    const monthDir = join(tmpDir, '2024-01');
    mkdirSync(monthDir, { recursive: true });
    writeFileSync(join(monthDir, '01.jsonl'), '{"x":1}\n');

    const result = sweep(tmpDir);
    expect(result).toEqual({ removed: 0 });
    expect(existsSync(join(monthDir, '01.jsonl'))).toBe(true);
  });
});

describe('sweepOldFiles — monthly-subdir layout with positive EVENTS_RETENTION_DAYS', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = join(tmpdir(), `sweep-monthly-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    mkdirSync(tmpDir, { recursive: true });
    process.env.EVENTS_RETENTION_DAYS = '30';
    vi.resetModules();
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.EVENTS_RETENTION_DAYS;
    vi.resetModules();
  });

  it('removes an ancient month-partitioned file (YYYY-MM/DD.jsonl) and keeps a recent one', async () => {
    const { sweepOldFiles: sweep } = await import('../persistence/event-export.js');

    // Ancient: 2024-01-01 — well past 30 days
    const ancientMonthDir = join(tmpDir, '2024-01');
    mkdirSync(ancientMonthDir, { recursive: true });
    writeFileSync(join(ancientMonthDir, '01.jsonl'), '{"x":1}\n');

    // Recent: today's date — should be kept
    const today = new Date();
    const ym = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, '0')}`;
    const dd = String(today.getUTCDate()).padStart(2, '0');
    const recentMonthDir = join(tmpDir, ym);
    mkdirSync(recentMonthDir, { recursive: true });
    writeFileSync(join(recentMonthDir, `${dd}.jsonl`), '{"y":2}\n');

    const now = Date.now();
    const result = sweep(tmpDir, now);
    expect(result.removed).toBe(1);
    expect(existsSync(join(ancientMonthDir, '01.jsonl'))).toBe(false);
    expect(existsSync(join(recentMonthDir, `${dd}.jsonl`))).toBe(true);
  });

  it('still handles legacy flat root files (YYYY-MM-DD.jsonl) when EVENTS_RETENTION_DAYS is set', async () => {
    const { sweepOldFiles: sweep } = await import('../persistence/event-export.js');

    const now = new Date('2026-05-15T00:00:00Z').getTime();
    // Flat legacy file — ancient
    writeFileSync(join(tmpDir, '2025-10-01.jsonl'), '{"x":1}\n');
    // Flat legacy file — recent
    writeFileSync(join(tmpDir, '2026-05-10.jsonl'), '{"x":1}\n');

    const result = sweep(tmpDir, now);
    expect(result.removed).toBe(1);
    expect(existsSync(join(tmpDir, '2025-10-01.jsonl'))).toBe(false);
    expect(existsSync(join(tmpDir, '2026-05-10.jsonl'))).toBe(true);
  });
});

describe('flushFromBridgeState', () => {
  it('extracts the right arrays from nested gameState + lastAppState shape', () => {
    // After the #61 nested-AppState refactor, game-store events live at
    // gameState.execution.events (taskLogs was dropped at v24).
    const gameState = {
      execution: {
        events: [{ id: 'g1', type: 'task.created', timestamp: '2026-05-15T10:00:00Z', entity: {}, details: {} }],
      },
    };
    const lastAppState = {
      planner: {
        eventStream: [{ id: 'p1', type: 'task.created', timestamp: '2026-05-15T10:00:02Z', entity: {}, payload: {}, metadata: {} }],
      },
    };

    const result = flushFromBridgeState(dir, { gameState, lastAppState });

    expect(result.totalAppended).toBe(2);
    const written = readJsonl(join(dir, '2026-05-15.jsonl'));
    expect(new Set(written.map((r) => r.store))).toEqual(new Set(['gameStore', 'plannerStore']));
  });

  it('handles missing fields gracefully (no events, no gameState, no lastAppState)', () => {
    expect(() => flushFromBridgeState(dir, {})).not.toThrow();
    expect(flushFromBridgeState(dir, {}).totalAppended).toBe(0);
    expect(flushFromBridgeState(dir, { gameState: null, lastAppState: null }).totalAppended).toBe(0);
  });

  it('does NOT create the events dir when there is nothing to flush', () => {
    const emptyDir = join(dir, 'empty-events');
    flushFromBridgeState(emptyDir, {});
    expect(existsSync(emptyDir)).toBe(false);
  });
});
