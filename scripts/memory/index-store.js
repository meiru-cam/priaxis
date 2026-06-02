// scripts/memory/index-store.js
// Read/write the case index. Shared by the build CLI (write + diff-read) and
// the bridge route (mtime-cached read).
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function readCasesFile(indexPath) {
  if (!existsSync(indexPath)) return [];
  const out = [];
  for (const line of readFileSync(indexPath, 'utf8').split('\n')) {
    const s = line.trim();
    if (s) { try { out.push(JSON.parse(s)); } catch { /* skip malformed */ } }
  }
  return out;
}

export function readMeta(dir) {
  const p = join(dir, '_meta.json');
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

export function writeIndex(dir, cases, { model, dim }) {
  mkdirSync(dir, { recursive: true });
  const sorted = [...cases].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  writeFileSync(join(dir, 'index.jsonl'), sorted.map((c) => JSON.stringify(c)).join('\n') + (sorted.length ? '\n' : ''));
  writeFileSync(join(dir, '_meta.json'), JSON.stringify({ model, dim, builtAt: new Date().toISOString(), count: sorted.length }, null, 2));
}

const _cache = { path: null, mtimeMs: 0, cases: [] };
export function loadIndexCached(indexPath) {
  if (!existsSync(indexPath)) { _cache.path = indexPath; _cache.mtimeMs = 0; _cache.cases = []; return []; }
  const mtimeMs = statSync(indexPath).mtimeMs;
  if (_cache.path !== indexPath || _cache.mtimeMs !== mtimeMs) {
    _cache.path = indexPath; _cache.mtimeMs = mtimeMs; _cache.cases = readCasesFile(indexPath);
  }
  return _cache.cases;
}
