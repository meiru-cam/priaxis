/**
 * Synchronous append-only writer for the behavioral telemetry corpus.
 * One JSONL line per event, partitioned by month: runs/events/YYYY-MM/DD.jsonl.
 */
import { existsSync, mkdirSync, appendFileSync } from 'fs';
import { join } from 'path';

export function appendEvent(eventsDir, record, now = Date.now()) {
  const ts = typeof record?.ts === 'string' && record.ts.length >= 10
    ? record.ts
    : new Date(now).toISOString();
  const ym = ts.slice(0, 7);   // YYYY-MM
  const dd = ts.slice(8, 10);  // DD
  const monthDir = join(eventsDir, ym);
  if (!existsSync(monthDir)) mkdirSync(monthDir, { recursive: true });
  const file = join(monthDir, `${dd}.jsonl`);
  appendFileSync(file, JSON.stringify(record) + '\n');
  return file;
}
