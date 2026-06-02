/**
 * Bridge client for POST /classify-quest-skills.
 *
 * Fire-and-forget client used by quest-slice on quest creation and edits.
 * On any failure (no token, network, http error), resolves with
 * `{ skills: [], error }` so callers can simply skip writing skills.
 *
 * See docs/superpowers/specs/2026-05-10-skills-foundation.md §5.
 */

import { BRIDGE_URL, bridgeHeaders } from './bridge';

export interface ClassifierInput {
    title: string;
    /** Single string — matches MainQuest.definitionOfDone. The bridge accepts
     *  either string or string[] and normalises internally. */
    definitionOfDone: string;
    seasonValues: string[];
    existingSkills: string[];
    capRemaining: number;
}

export interface ClassifierResult {
    skills: string[];
    mergeProposal?: { newCandidate: string; similarTo: string };
    error?: string;
}

export async function classifyQuestSkills(input: ClassifierInput): Promise<ClassifierResult> {
    // Read token at call time so tests using vi.stubEnv (and any runtime env
    // changes) actually take effect. Module-scope const captures import-time
    // value once and would silently bypass the test stub.
    const token = (import.meta.env.VITE_BRIDGE_TOKEN as string | undefined) || '';
    if (!token) {
        return { skills: [], error: 'no_token' };
    }
    try {
        const res = await fetch(`${BRIDGE_URL}/classify-quest-skills`, {
            method: 'POST',
            headers: bridgeHeaders(),
            body: JSON.stringify(input),
        });
        if (!res.ok) return { skills: [], error: `http_${res.status}` };
        const json = (await res.json()) as Partial<ClassifierResult>;
        return {
            skills: Array.isArray(json.skills) ? json.skills : [],
            mergeProposal: json.mergeProposal,
            error: json.error,
        };
    } catch (e) {
        return { skills: [], error: e instanceof Error ? e.message : 'unknown' };
    }
}
