import { describe, it, expect } from 'vitest';
import type { TelemetryEvent } from '../../lib/telemetry/types';

describe('TelemetryEvent', () => {
  it('accepts a fully-formed event', () => {
    const e: TelemetryEvent = {
      schemaVersion: 1, id: 'tel_1', ts: '2026-05-22T00:00:00.000Z', seq: 0,
      actor: 'user', entity: { type: 'task', id: 't1', name: 'X' }, action: 'created',
    };
    expect(e.action).toBe('created');
  });
  it('accepts an agent actor template literal', () => {
    const a: TelemetryEvent['actor'] = 'agent:dopamine';
    expect(a.startsWith('agent:')).toBe(true);
  });
});
