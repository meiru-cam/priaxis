/**
 * Optional Langfuse mirror. The local capture sink is the source of truth;
 * this is the viz/score layer. Every fn is a no-op unless BOTH keys are set.
 * Verdict->score is intentionally NOT wired here (deferred with the join).
 */
let _client;

export function isEnabled() {
  return Boolean(process.env.LANGFUSE_PUBLIC_KEY && process.env.LANGFUSE_SECRET_KEY);
}

async function getClient() {
  if (_client) return _client;
  const { Langfuse } = await import('langfuse');
  _client = new Langfuse({
    publicKey: process.env.LANGFUSE_PUBLIC_KEY,
    secretKey: process.env.LANGFUSE_SECRET_KEY,
    baseUrl: process.env.LANGFUSE_HOST || 'https://cloud.langfuse.com',
  });
  return _client;
}

/**
 * Mirror one agent run: a trace + one generation per step. Flushes before
 * returning (scheduled agents exit immediately). Returns the trace id, or
 * undefined when disabled.
 */
export async function logRun({ traceId, agent, model, input, steps, finalText }) {
  if (!isEnabled()) return undefined;
  const client = await getClient();
  const trace = client.trace({ id: traceId, name: agent, input, output: finalText });
  for (const step of steps) {
    trace.generation({
      name: `${agent}:step-${step.index}`,
      model,
      input: step.requestMessages,
      output: step.responseText,
      usage: { input: step.usage?.promptTokens ?? 0, output: step.usage?.completionTokens ?? 0 },
    });
  }
  await client.flushAsync();
  return traceId;
}
