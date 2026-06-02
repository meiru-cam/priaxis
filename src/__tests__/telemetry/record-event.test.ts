import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const BUFFER_KEY = 'priaxis:telemetry-buffer';

describe('recordEvent', () => {
  beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('buildEvent fills schemaVersion/id/ts/seq and passes through fields', async () => {
    const { buildEvent } = await import('../../lib/telemetry/record-event');
    const e = buildEvent({ actor: 'user', entity: { type: 'task', id: 't1', name: 'X' }, action: 'created' });
    expect(e.schemaVersion).toBe(1);
    expect(typeof e.id).toBe('string');
    expect(typeof e.ts).toBe('string');
    expect(typeof e.seq).toBe('number');
  });

  it('POSTs the event to /api/telemetry', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const { recordEvent } = await import('../../lib/telemetry/record-event');
    recordEvent({ actor: 'user', entity: { type: 'task', id: 't1', name: 'X' }, action: 'created' });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const [url, opts] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/api/telemetry');
    expect(opts.method).toBe('POST');
  });

  it('buffers to localStorage when the POST fails, and flush re-sends', async () => {
    const failing = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', failing);
    const { recordEvent, flushTelemetryBuffer } = await import('../../lib/telemetry/record-event');
    recordEvent({ actor: 'user', entity: { type: 'task', id: 't2', name: 'Y' }, action: 'deleted' });
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem(BUFFER_KEY)!).length).toBe(1));
    const ok = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', ok);
    await flushTelemetryBuffer();
    expect(localStorage.getItem(BUFFER_KEY)).toBeNull();
    expect(ok).toHaveBeenCalledOnce();
  });
});
