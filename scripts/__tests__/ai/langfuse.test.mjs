import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { isEnabled, logRun } from '../../ai/langfuse.js';

describe('langfuse wrapper', () => {
  const saved = {};
  beforeEach(() => {
    saved.pub = process.env.LANGFUSE_PUBLIC_KEY;
    saved.sec = process.env.LANGFUSE_SECRET_KEY;
    delete process.env.LANGFUSE_PUBLIC_KEY;
    delete process.env.LANGFUSE_SECRET_KEY;
  });
  afterEach(() => {
    if (saved.pub === undefined) delete process.env.LANGFUSE_PUBLIC_KEY; else process.env.LANGFUSE_PUBLIC_KEY = saved.pub;
    if (saved.sec === undefined) delete process.env.LANGFUSE_SECRET_KEY; else process.env.LANGFUSE_SECRET_KEY = saved.sec;
  });

  it('isEnabled is false unless BOTH keys present', () => {
    expect(isEnabled()).toBe(false);
    process.env.LANGFUSE_PUBLIC_KEY = 'pk';
    expect(isEnabled()).toBe(false);
    process.env.LANGFUSE_SECRET_KEY = 'sk';
    expect(isEnabled()).toBe(true);
  });

  it('logRun is a no-op returning undefined when disabled (no network)', async () => {
    const out = await logRun({ traceId: 't', agent: 'a', model: 'm', input: {}, steps: [], finalText: 'x' });
    expect(out).toBeUndefined();
  });
});
