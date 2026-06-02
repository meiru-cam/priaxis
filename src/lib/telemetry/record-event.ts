import { BRIDGE_URL, bridgeHeaders } from '../bridge';
import { createPrefixedId } from '../id';
import type { RecordEventInput, TelemetryEvent } from './types';

const BUFFER_KEY = 'priaxis:telemetry-buffer';
const MAX_BUFFER = 500;
let seqCounter = 0;

export function buildEvent(input: RecordEventInput): TelemetryEvent {
  return {
    schemaVersion: 1,
    id: input.id ?? createPrefixedId('tel', 9),
    ts: new Date().toISOString(),
    seq: seqCounter++,
    actor: input.actor,
    entity: input.entity,
    action: input.action,
    ...(input.diff ? { diff: input.diff } : {}),
    ...(input.snapshot !== undefined ? { snapshot: input.snapshot } : {}),
    ...(input.provenance ? { provenance: input.provenance } : {}),
    ...(input.meta ? { meta: input.meta } : {}),
  };
}

export function recordEvent(input: RecordEventInput): TelemetryEvent {
  const event = buildEvent(input);
  void postEvent(event);
  return event;
}

async function postEvent(event: TelemetryEvent): Promise<void> {
  try {
    const res = await fetch(`${BRIDGE_URL}/api/telemetry`, {
      method: 'POST',
      headers: bridgeHeaders(),
      body: JSON.stringify(event),
    });
    if (!res || !res.ok) throw new Error(`telemetry ${res?.status}`);
  } catch {
    bufferEvent(event);
  }
}

function bufferEvent(event: TelemetryEvent): void {
  try {
    const raw = localStorage.getItem(BUFFER_KEY);
    const buf: TelemetryEvent[] = raw ? JSON.parse(raw) : [];
    buf.push(event);
    while (buf.length > MAX_BUFFER) buf.shift();
    localStorage.setItem(BUFFER_KEY, JSON.stringify(buf));
  } catch {
    /* localStorage unavailable — drop silently */
  }
}

export async function flushTelemetryBuffer(): Promise<void> {
  let buf: TelemetryEvent[] = [];
  try {
    const raw = localStorage.getItem(BUFFER_KEY);
    buf = raw ? JSON.parse(raw) : [];
  } catch {
    return;
  }
  if (buf.length === 0) return;
  localStorage.removeItem(BUFFER_KEY);
  for (const event of buf) await postEvent(event);
}
