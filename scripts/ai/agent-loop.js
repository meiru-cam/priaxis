/**
 * Hand-rolled DeepSeek tool-call loop. THE single choke point for agent LLM
 * calls — every run is captured to the local sink and (optionally) mirrored
 * to Langfuse. Both the bridge route and scheduled agents call this.
 */
import { randomUUID } from 'node:crypto';
import { deepseekChat } from './deepseek-provider.js';
import { buildTrace, appendTrace, defaultCallsDir } from './llm-capture.js';
import { isEnabled as langfuseEnabled, logRun as langfuseLogRun } from './langfuse.js';

const MAX_TURNS_DEFAULT = 6;

function safeParseArgs(raw) {
  if (raw == null) return {};
  if (typeof raw === 'object') return raw;
  try { return JSON.parse(raw); } catch { return { _raw: String(raw) }; }
}

export async function runAgent({
  agent,
  systemPrompt,
  messages,
  tools = [],
  toolHandlers = {},
  maxTurns = MAX_TURNS_DEFAULT,
  model,
  contextRef,
  callsDir = defaultCallsDir(),
  signal,
}) {
  const traceId = randomUUID();
  const start = Date.now();
  const steps = [];
  const allToolCalls = [];
  const totals = { promptTokens: 0, completionTokens: 0 };

  const msgs = [];
  if (systemPrompt) msgs.push({ role: 'system', content: systemPrompt });
  for (const m of messages) msgs.push(m);

  let finalText = '';
  let resolvedModel = model || process.env.DEEPSEEK_MODEL || 'deepseek-chat';
  let turn = 0;
  let loopError;

  // Capture-first: any error inside the loop (incl. a provider failure) still
  // gets a partial trace written below before we rethrow — a content-filtered
  // or failed run is exactly the kind of signal the corpus must not lose.
  try {
    while (turn < maxTurns) {
      turn += 1;
      const requestMessages = msgs.map(m => ({ ...m }));
      const dsResp = await deepseekChat(msgs, tools, { model, signal });
      // DeepSeek can return choices[0].message === null (e.g. content filter).
      const responseMessage = dsResp.responseMessage ?? {};
      const { finishReason, usage, model: usedModel, latencyMs } = dsResp;
      resolvedModel = usedModel || resolvedModel;

      totals.promptTokens += usage.promptTokens;
      totals.completionTokens += usage.completionTokens;

      const rawToolCalls = Array.isArray(responseMessage.tool_calls) ? responseMessage.tool_calls : [];
      const toolCalls = rawToolCalls.map(tc => ({ name: tc.function?.name, args: safeParseArgs(tc.function?.arguments) }));

      steps.push({
        index: turn - 1,
        requestMessages,
        responseText: responseMessage.content || '',
        toolCalls,
        finishReason,
        usage,
        latencyMs,
      });
      allToolCalls.push(...toolCalls);

      if (rawToolCalls.length > 0 && turn < maxTurns) {
        msgs.push(responseMessage);
        for (const tc of rawToolCalls) {
          const name = tc.function?.name;
          const args = safeParseArgs(tc.function?.arguments);
          const handler = toolHandlers[name];
          let result;
          if (typeof handler !== 'function') {
            result = { error: `No handler registered for tool "${name}"` };
          } else {
            try { result = await handler(args); }
            catch (err) { result = { error: err instanceof Error ? err.message : String(err) }; }
          }
          msgs.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result) });
        }
        continue;
      }

      finalText = responseMessage.content || '';
      break;
    }
  } catch (err) {
    loopError = err instanceof Error ? err : new Error(String(err));
  }

  const durationMs = Date.now() - start;
  const input = {
    ...(systemPrompt ? { systemPrompt } : {}),
    messages,
    ...(contextRef ? { contextRef } : {}),
  };

  let langfuseTraceId;
  if (langfuseEnabled()) {
    try {
      langfuseTraceId = await langfuseLogRun({ traceId, agent, model: resolvedModel, input, steps, finalText });
    } catch { /* Langfuse must never break the agent */ }
  }

  const trace = buildTrace({
    traceId, agent, model: resolvedModel, input, steps,
    output: { text: finalText, ...(loopError ? { error: loopError.message } : {}) },
    durationMs, langfuseTraceId,
  });
  try { appendTrace(callsDir, trace); }
  catch { /* capture must never break the agent's primary job */ }

  if (loopError) throw loopError;

  return { traceId, text: finalText, toolCalls: allToolCalls, steps, usage: totals, durationMs };
}
