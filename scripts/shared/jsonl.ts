// scripts/shared/jsonl.ts
//
// Shared JSONL (JSON Lines) utilities for reading, writing, and appending
// structured data. Used by trajectory logging, training data export, and
// council session collection.

import { appendFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';

/**
 * Reads all entries from a single JSONL file, skipping malformed lines.
 * Returns an empty array if the file does not exist or is unreadable.
 */
export function readJsonlFile<T>(filePath: string): T[] {
  let content: string;
  try {
    content = readFileSync(filePath, 'utf8');
  } catch {
    return [];
  }

  const entries: T[] = [];
  for (const line of content.split('\n')) {
    if (line.trim() === '') continue;
    try {
      entries.push(JSON.parse(line) as T);
    } catch { /* skip malformed lines */ }
  }
  return entries;
}

/**
 * Reads all .jsonl files from a directory and parses their entries.
 * Optionally filters entries with a predicate. Files are sorted by name.
 * Returns an empty array if the directory does not exist.
 */
export function readJsonlDir<T>(dir: string, filter?: (entry: T) => boolean): T[] {
  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort();
  } catch {
    return [];
  }

  const entries: T[] = [];
  for (const file of files) {
    const fileEntries = readJsonlFile<T>(join(dir, file));
    if (filter) {
      entries.push(...fileEntries.filter(filter));
    } else {
      entries.push(...fileEntries);
    }
  }
  return entries;
}

/**
 * Appends a single entry as a JSON line to the given file.
 * Creates the parent directory if it doesn't exist.
 */
export function appendJsonlEntry(filePath: string, entry: unknown): void {
  mkdirSync(dirname(filePath), { recursive: true });
  appendFileSync(filePath, JSON.stringify(entry) + '\n', 'utf8');
}

/**
 * Writes an array of entries to a JSONL file (overwriting any existing content).
 * Creates the parent directory if it doesn't exist.
 */
export function writeJsonlFile(filePath: string, entries: unknown[]): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const content = entries.map((e) => JSON.stringify(e)).join('\n');
  writeFileSync(filePath, content + (content ? '\n' : ''), 'utf8');
}
