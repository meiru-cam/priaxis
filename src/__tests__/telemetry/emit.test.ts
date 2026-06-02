import { it, expect, vi, beforeEach } from 'vitest';

beforeEach(() => vi.restoreAllMocks());

it('emitEntityEvent forwards a typed event to recordEvent', async () => {
  const rec = vi.fn();
  vi.doMock('../../lib/telemetry/record-event', () => ({ recordEvent: rec, buildEvent: vi.fn(), flushTelemetryBuffer: vi.fn() }));
  // resetModules ensures emit.ts is re-evaluated with the doMock in effect.
  // Without this, setup-rtl's transitive import of task-slice→emit caches the
  // real emit module before this test file runs.
  vi.resetModules();
  const { emitEntityEvent } = await import('../../lib/telemetry/emit');
  emitEntityEvent('user', { type: 'quest', id: 'q1', name: 'Q' }, 'updated', { diff: { x: { from: 1, to: 2 } } });
  expect(rec).toHaveBeenCalledWith(expect.objectContaining({ actor: 'user', action: 'updated' }));
  vi.doUnmock('../../lib/telemetry/record-event');
});
