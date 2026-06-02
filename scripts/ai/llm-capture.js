/**
 * Append-only writer for the LLM-call corpus, parallel to the behavioral
 * telemetry corpus (scripts/persistence/event-log.js). One JSONL line per
 * agent RUN, partitioned by month: runs/llm-calls/YYYY-MM/DD.jsonl.
 *
 * @typedef {Object} AgentStep
 * @property {number} index
 * @property {Array<{role:string, content?:string}>} requestMessages
 * @property {string} responseText
 * @property {Array<{name:string, args:Object}>} toolCalls
 * @property {string} finishReason
 * @property {{promptTokens:number, completionTokens:number}} usage
 * @property {number} latencyMs
 *
 * @typedef {Object} LLMCallTrace
 * @property {1} schemaVersion
 * @property {string} traceId
 * @property {string} ts
 * @property {string} agent
 * @property {'deepseek'|'claude'} provider
 * @property {string} model
 * @property {Object} input
 * @property {AgentStep[]} steps
 * @property {Object} output
 * @property {null} verdict
 * @property {string} [langfuseTraceId]
 * @property {number} durationMs
 */
import { existsSync, mkdirSync, appendFileSync } from 'fs';
import { join } from 'path';

export function defaultCallsDir() {
  return join(process.cwd(), 'runs', 'llm-calls');
}

/** @returns {LLMCallTrace} */
export function buildTrace({ traceId, agent, provider = 'deepseek', model, input, steps, output, durationMs, langfuseTraceId }) {
  return {
    schemaVersion: 1,
    traceId,
    ts: new Date().toISOString(),
    agent,
    provider,
    model,
    input,
    steps,
    output,
    verdict: null,
    ...(langfuseTraceId ? { langfuseTraceId } : {}),
    durationMs,
  };
}

/** Mirrors event-log.js#appendEvent: path keyed off record.ts. */
export function appendTrace(callsDir, trace, now = Date.now()) {
  const ts = typeof trace?.ts === 'string' && trace.ts.length >= 10
    ? trace.ts
    : new Date(now).toISOString();
  const ym = ts.slice(0, 7);   // YYYY-MM
  const dd = ts.slice(8, 10);  // DD
  const monthDir = join(callsDir, ym);
  if (!existsSync(monthDir)) mkdirSync(monthDir, { recursive: true });
  const file = join(monthDir, `${dd}.jsonl`);
  appendFileSync(file, JSON.stringify(trace) + '\n');
  return file;
}
