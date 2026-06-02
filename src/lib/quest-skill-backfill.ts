/**
 * One-shot backfill of skill tags for existing active quests.
 *
 * See docs/superpowers/specs/2026-05-10-skills-foundation.md §7.
 */
import { classifyQuestSkills } from './quest-skill-classifier';
import { SKILL_REGISTRY_CAP } from '../stores/slices/personal-skills-slice';
import type { MainQuest, Season } from '../types/task';

interface BackfillArgs {
    quests: MainQuest[];
    seasons: Season[];
    updateQuest: (id: string, updates: Partial<MainQuest>) => void;
    registryNames: string[];
    /** Sleep between classifier calls to avoid rate-limit storms. */
    gapMs?: number;
}

interface BackfillResult {
    classifiedCount: number;
    attempted: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function backfillQuestSkills({
    quests,
    seasons,
    updateQuest,
    registryNames,
    gapMs = 100,
}: BackfillArgs): Promise<BackfillResult> {
    const eligible = quests.filter(
        (q) => q.status === 'active' && (!q.skills || q.skills.length === 0),
    );
    let classified = 0;
    for (const q of eligible) {
        const linkedSeason = q.seasonId ? seasons.find((s) => s.id === q.seasonId) : undefined;
        const result = await classifyQuestSkills({
            title: q.title,
            definitionOfDone: q.definitionOfDone || '',
            seasonValues: linkedSeason?.values || [],
            existingSkills: registryNames,
            capRemaining: Math.max(0, SKILL_REGISTRY_CAP - registryNames.length),
        });
        if (result.skills.length > 0) {
            updateQuest(q.id, { skills: result.skills });
            classified++;
        }
        if (gapMs > 0) await sleep(gapMs);
    }
    return { classifiedCount: classified, attempted: eligible.length };
}
