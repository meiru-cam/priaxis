// scripts/__tests__/memory/index-store.test.mjs
import { describe, it, expect, beforeEach } from 'vitest';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readCasesFile, writeIndex, loadIndexCached } from '../../memory/index-store.js';

let dir, indexPath;
beforeEach(() => {
  dir = join(tmpdir(), `cases-${Date.now()}-${Math.random()}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  indexPath = join(dir, 'index.jsonl');
});

const C = (id) => ({ id, kind: 'episode', date: '2026-05-18', period: 'weekly', situationText: id, meta: {}, embedding: [1, 0], embedModel: 'm', ts: '2026-05-18' });

describe('writeIndex / readCasesFile', () => {
  it('writes index.jsonl (sorted by id) + _meta.json and reads them back', () => {
    writeIndex(dir, [C('b'), C('a')], { model: 'm', dim: 2 });
    expect(readFileSync(indexPath, 'utf8').trim().split('\n').map((l) => JSON.parse(l).id)).toEqual(['a', 'b']);
    const meta = JSON.parse(readFileSync(join(dir, '_meta.json'), 'utf8'));
    expect(meta).toMatchObject({ model: 'm', dim: 2, count: 2 });
    expect(meta.builtAt).toBeTruthy();
    expect(readCasesFile(indexPath).map((c) => c.id)).toEqual(['a', 'b']);
  });
  it('readCasesFile returns [] for a missing file', () => {
    expect(readCasesFile(join(dir, 'nope.jsonl'))).toEqual([]);
  });
});

describe('loadIndexCached', () => {
  it('re-reads after the file mtime changes', () => {
    writeIndex(dir, [C('a')], { model: 'm', dim: 2 });
    expect(loadIndexCached(indexPath).map((c) => c.id)).toEqual(['a']);
    writeFileSync(indexPath, JSON.stringify(C('z')) + '\n');
    expect(loadIndexCached(indexPath).map((c) => c.id)).toEqual(['z']);
  });
});
