import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  parseAffirmationFromHtml,
  readLog,
  appendEntry,
  selectFallback,
  COLD_START_SEED,
  getDaily,
} from '../persistence/affirmation-store.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const FIXTURE = readFileSync(join(__dirname, 'fixtures', 'louisehay-affirmations.html'), 'utf8');

describe('parseAffirmationFromHtml', () => {
  it("extracts today's affirmation text from the louisehay.com page", () => {
    const text = parseAffirmationFromHtml(FIXTURE);
    expect(text).toBeTruthy();
    expect(typeof text).toBe('string');
    expect(text.length).toBeGreaterThan(5);
    expect(text.length).toBeLessThan(300);
  });

  it('returns null for empty or unrecognized HTML', () => {
    expect(parseAffirmationFromHtml('')).toBeNull();
    expect(parseAffirmationFromHtml('<html><body>nothing here</body></html>')).toBeNull();
    expect(parseAffirmationFromHtml(null)).toBeNull();
  });
});

describe('readLog / appendEntry', () => {
  let logPath;

  beforeEach(() => {
    const dir = join(tmpdir(), `affirm-test-${Date.now()}-${Math.random()}`);
    mkdirSync(dir, { recursive: true });
    logPath = join(dir, 'affirmations.jsonl');
  });

  it('returns [] when the log file is missing', () => {
    expect(readLog(logPath)).toEqual([]);
  });

  it('appends an entry and reads it back', () => {
    appendEntry(logPath, { date: '2026-05-07', text: 'hello', source: 'test', fetchedAt: 't' });
    const log = readLog(logPath);
    expect(log).toHaveLength(1);
    expect(log[0].text).toBe('hello');
  });

  it('preserves order across multiple appends', () => {
    appendEntry(logPath, { date: '2026-05-07', text: 'a', source: 'test', fetchedAt: 't' });
    appendEntry(logPath, { date: '2026-05-08', text: 'b', source: 'test', fetchedAt: 't' });
    expect(readLog(logPath).map(e => e.date)).toEqual(['2026-05-07', '2026-05-08']);
  });

  it('skips malformed lines without throwing', () => {
    writeFileSync(
      logPath,
      '{"date":"2026-05-07","text":"good","source":"x","fetchedAt":"y"}\nNOT-JSON\n{"date":"2026-05-08","text":"good2","source":"x","fetchedAt":"z"}\n'
    );
    expect(readLog(logPath)).toHaveLength(2);
  });
});

describe('selectFallback', () => {
  it('picks from log when log is non-empty', () => {
    const log = [
      { date: '2026-05-01', text: 'old1', source: 'louisehay.com', fetchedAt: 't' },
      { date: '2026-05-02', text: 'old2', source: 'louisehay.com', fetchedAt: 't' },
    ];
    const pick = selectFallback({ log, seed: COLD_START_SEED });
    expect(pick.fromFallback).toBe(true);
    expect(['old1', 'old2']).toContain(pick.text);
    expect(pick.source).toBe('louisehay.com');
    expect(['2026-05-01', '2026-05-02']).toContain(pick.originalDate);
  });

  it('picks from seed when log is empty', () => {
    const pick = selectFallback({ log: [], seed: COLD_START_SEED });
    expect(pick.fromFallback).toBe(true);
    expect(pick.source).toBe('seed');
    expect(COLD_START_SEED).toContain(pick.text);
    expect(pick.originalDate).toBeUndefined();
  });
});

describe('COLD_START_SEED', () => {
  it('is exactly the 5 user-approved sentences', () => {
    expect(COLD_START_SEED).toEqual([
      'I am exactly where I need to be.',
      'I am who I am and this is enough.',
      'I trust myself to figure this out.',
      'I am allowed to rest and still be enough.',
      'What I need is already on its way.',
    ]);
  });
});

describe('getDaily integration', () => {
  let logPath;

  beforeEach(() => {
    const dir = join(tmpdir(), `getdaily-test-${Date.now()}-${Math.random()}`);
    mkdirSync(dir, { recursive: true });
    logPath = join(dir, 'affirmations.jsonl');
  });

  it('returns cached entry when today is already in log', async () => {
    appendEntry(logPath, { date: '2026-05-07', text: 'cached', source: 'louisehay.com', fetchedAt: 't' });
    const r = await getDaily({
      today: '2026-05-07',
      logPath,
      fetchFn: async () => { throw new Error('should not fetch'); },
    });
    expect(r).toEqual({ date: '2026-05-07', text: 'cached', source: 'louisehay.com', fromFallback: false });
  });

  it('scrapes + appends + returns when today not cached', async () => {
    const r = await getDaily({
      today: '2026-05-07',
      logPath,
      fetchFn: async () => FIXTURE,
      now: () => '2026-05-07T08:00:00Z',
    });
    expect(r.fromFallback).toBe(false);
    expect(r.source).toBe('louisehay.com');
    expect(r.text.length).toBeGreaterThan(5);
    expect(readLog(logPath)).toHaveLength(1);
  });

  it('falls back to log when fetch fails and log non-empty', async () => {
    appendEntry(logPath, { date: '2026-05-01', text: 'past', source: 'louisehay.com', fetchedAt: 't' });
    const r = await getDaily({
      today: '2026-05-07',
      logPath,
      fetchFn: async () => { throw new Error('network down'); },
    });
    expect(r.fromFallback).toBe(true);
    expect(r.source).toBe('louisehay.com');
    expect(r.text).toBe('past');
    expect(r.originalDate).toBe('2026-05-01');
  });

  it('falls back to seed when fetch fails and log empty', async () => {
    const r = await getDaily({
      today: '2026-05-07',
      logPath,
      fetchFn: async () => { throw new Error('network down'); },
    });
    expect(r.fromFallback).toBe(true);
    expect(r.source).toBe('seed');
    expect(COLD_START_SEED).toContain(r.text);
  });

  // TOCTOU re-check: simulate a concurrent writer that wins the race between
  // scrape and append. The function must NOT append a duplicate row for the
  // same date.
  it('does not append a duplicate row when another writer logs the same date during the scrape', async () => {
    const r = await getDaily({
      today: '2026-05-07',
      logPath,
      fetchFn: async () => {
        // Another process (e.g. pm2 cron firing while bridge startup catch-up
        // is mid-scrape) appends first.
        appendEntry(logPath, { date: '2026-05-07', text: 'racer-wins', source: 'louisehay.com', fetchedAt: 't' });
        return FIXTURE;
      },
    });
    expect(r.fromFallback).toBe(false);
    const entries = readLog(logPath).filter(e => e.date === '2026-05-07');
    expect(entries).toHaveLength(1);
  });
});
