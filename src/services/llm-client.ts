/**
 * LLM Client — service-level seam for narrative generation.
 *
 * Wired to the DeepSeek agent loop on the bridge (`POST /ai/deepseek/query`,
 * reached from the browser via the vite `/mcp` proxy). The `generateReport`
 * dispatchers in `reflection-service.ts` build a prompt and call `callLLM`;
 * every call is captured to the `runs/llm-calls/` corpus on the bridge side.
 *
 * Resilient by design: on any bridge/network error this returns an empty
 * narrative rather than throwing, so the report falls back to its structured
 * body (see `ReportCard`) and "Regenerate" never crashes. Tests mock this
 * module to supply deterministic narratives.
 */

import { BRIDGE_TOKEN } from '../lib/bridge';

export type LLMPeriod = 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface LLMRequest {
    prompt: string;
    /** Period context for the capture's agent label / telemetry. */
    period?: LLMPeriod;
}

export interface LLMResponse {
    narrative: string;
}

/**
 * Constrains the model to emit ONLY the report. Without this, DeepSeek's default
 * chat persona wraps the report in conversational scaffolding — a "Here's a
 * summary…" preamble and a trailing "Would you like me to…" offer — which then
 * gets stored verbatim as the narrative and pollutes the saved report (and any
 * training data derived from it).
 */
const REPORT_SYSTEM_PROMPT =
    'You write a concise personal reflection report in GitHub-flavored Markdown, grounded only in the data provided. ' +
    'Output ONLY the report itself. Do NOT add any conversational preamble (e.g. "Here is a summary…"), sign-off, ' +
    'or trailing offer/question (e.g. "Would you like me to…", "Let me know…"). Begin directly with the report content. ' +
    'Do not refer to yourself or to being an AI.';

/**
 * Defense-in-depth for `REPORT_SYSTEM_PROMPT`: strip a leading conversational
 * preamble line and/or a trailing offer/question line if the model still emits
 * one. Patterns are anchored to distinctive chat phrasings so structured report
 * content (headings, tables, lists) is never touched.
 */
export function stripConversationalWrapper(text: string): string {
    const lines = text.split('\n');
    const trimEmpty = () => {
        while (lines.length && lines[0].trim() === '') lines.shift();
        while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
    };
    trimEmpty();
    const first = lines[0]?.trim() ?? '';
    if (
        !first.startsWith('#') && !first.startsWith('|') &&
        /^(sure[,!.]?\s*)?(here('?s| is| are)\b|below is\b|i'?ve put together\b|certainly[,!.]?\s)/i.test(first)
    ) {
        lines.shift();
        trimEmpty();
    }
    const last = lines[lines.length - 1]?.trim() ?? '';
    if (/^(would you like|let me know|feel free|if you('?d| would) like|do you want|i can (help|also)|happy to|hope this helps)\b/i.test(last)) {
        lines.pop();
        trimEmpty();
    }
    return lines.join('\n').trim();
}

export async function callLLM(req: LLMRequest): Promise<LLMResponse> {
    try {
        const res = await fetch('/mcp/ai/deepseek/query', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(BRIDGE_TOKEN ? { 'x-bridge-token': BRIDGE_TOKEN } : {}),
            },
            body: JSON.stringify({
                messages: [{ role: 'user', content: req.prompt }],
                systemPrompt: REPORT_SYSTEM_PROMPT,
                agent: `reflection:${req.period ?? 'day'}`,
            }),
        });
        if (!res.ok) {
            console.warn(`[llm-client] DeepSeek request failed: HTTP ${res.status}`);
            return { narrative: '' };
        }
        const data = (await res.json()) as { text?: string };
        return { narrative: stripConversationalWrapper(data.text ?? '') };
    } catch (err) {
        console.warn('[llm-client] DeepSeek request error:', err);
        return { narrative: '' };
    }
}
