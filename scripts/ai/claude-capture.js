/**
 * Capture a Claude Agent SDK run into the LLM-call corpus, in the same
 * LLMCallTrace shape the DeepSeek loop (agent-loop.js) writes. This brings the
 * Claude lane (forecast-board-agent, and any other SDK `query()` caller) to
 * parity with the captured DeepSeek lane: every run lands in
 * runs/llm-calls/YYYY-MM/DD.jsonl with a traceId for a future verdict-join.
 *
 * The mapping reads only fields verified against @anthropic-ai/claude-agent-sdk
 * v0.2: assistant `message.content` blocks (text / tool_use with `.input`) and
 * best-effort per-turn `message.usage`, plus the terminal `result` message's
 * `subtype` / `result` / `total_cost_usd` / `is_error` and its authoritative
 * `usage` (input/output + cache tokens), recorded as the run total.
 */
import { randomUUID } from 'node:crypto';
import { buildTrace, appendTrace, defaultCallsDir } from './llm-capture.js';

/**
 * @param {Object} p
 * @param {string} p.agent           Agent label, e.g. 'forecast-board-agent'.
 * @param {string} p.model           Resolved model id, e.g. 'claude-sonnet-4-6'.
 * @param {Object} p.input           Run input to record (e.g. { prompt }).
 * @param {Array}  p.sdkMessages     The full SDK message stream, in order.
 * @param {number} p.durationMs      Wall-clock duration of the run.
 * @param {string} [p.callsDir]      Override the corpus dir (defaults to cwd/runs/llm-calls).
 * @returns {{ traceId:string, text:string, toolCalls:Array, usage:Object, costUsd?:number, durationMs:number }}
 */
export function captureClaudeRun({ agent, model, input, sdkMessages = [], durationMs, callsDir = defaultCallsDir() }) {
  const traceId = randomUUID();
  const assistantMsgs = sdkMessages.filter((m) => m && m.type === 'assistant');
  const resultMsg = sdkMessages.find((m) => m && m.type === 'result');

  const steps = [];
  const allToolCalls = [];
  let finalText = '';

  assistantMsgs.forEach((am, i) => {
    const content = Array.isArray(am.message?.content) ? am.message.content : [];
    let stepText = '';
    const toolCalls = [];
    for (const block of content) {
      if (block.type === 'text' && typeof block.text === 'string') {
        stepText += block.text;
      } else if (block.type === 'tool_use') {
        toolCalls.push({ name: block.name ?? 'unknown', args: block.input ?? {} });
      }
    }
    if (stepText) finalText += stepText;
    allToolCalls.push(...toolCalls);

    const u = am.message?.usage ?? {};
    steps.push({
      index: i,
      requestMessages: [], // the SDK abstracts the per-turn message stack; input holds the prompt
      responseText: stepText,
      toolCalls,
      finishReason: am.message?.stop_reason ?? (toolCalls.length ? 'tool_use' : 'stop'),
      usage: { promptTokens: u.input_tokens ?? 0, completionTokens: u.output_tokens ?? 0 },
      latencyMs: 0,
    });
  });

  // Fall back to the terminal result string if no text streamed as content blocks.
  if (!finalText && resultMsg?.subtype === 'success' && typeof resultMsg.result === 'string') {
    finalText = resultMsg.result;
  }

  const costUsd = typeof resultMsg?.total_cost_usd === 'number' ? resultMsg.total_cost_usd : undefined;
  const isError = !!resultMsg?.is_error || (resultMsg ? resultMsg.subtype !== 'success' : false);

  // Authoritative usage lives on the terminal result message (per-assistant-turn
  // usage is sparse and excludes cache tokens). Record it as the run total —
  // the per-step usage above stays as best-effort detail.
  const ru = resultMsg?.usage ?? {};
  const usage = {
    promptTokens: ru.input_tokens ?? 0,
    completionTokens: ru.output_tokens ?? 0,
    cacheReadTokens: ru.cache_read_input_tokens ?? 0,
    cacheCreationTokens: ru.cache_creation_input_tokens ?? 0,
  };

  const trace = buildTrace({
    traceId,
    agent,
    provider: 'claude',
    model,
    input,
    steps,
    output: {
      text: finalText,
      usage,
      ...(costUsd != null ? { costUsd } : {}),
      ...(isError ? { error: resultMsg?.subtype || 'error' } : {}),
    },
    durationMs,
  });

  // Capture must never break the agent's primary job.
  try { appendTrace(callsDir, trace); } catch { /* swallow */ }

  return { traceId, text: finalText, toolCalls: allToolCalls, usage, costUsd, durationMs };
}
