/**
 * derive-skill-xp.ts
 *
 * Pure, read-time derivation of per-skill totalXP from the event log.
 *
 * ── CANONICAL EVENT SHAPE (confirmed from personal-skills-slice.ts) ───────
 *
 *   type:    'skill.xp.v2'
 *   details: { skill: string, xp: number, questId?: string, value?: string }
 *
 * Skills are identified by name (string). The addSkillXP writer guards
 * xp > 0 before emitting, so negative amounts will never appear in real
 * data. This deriver is nonetheless defensive: it skips events whose
 * details.skill is not a string or whose details.xp is not a number.
 *
 * ── USAGE ─────────────────────────────────────────────────────────────────
 *
 *   // Compute once per events array (e.g. inside useMemo in a component):
 *   const xpMap = deriveSkillXPMap(events);
 *   const codingXP = xpMap.get('Coding') ?? 0;
 *
 *   // Or for a single skill:
 *   const writingXP = deriveSkillTotalXP(events, 'Writing');
 *
 * ── PARITY ────────────────────────────────────────────────────────────────
 *
 * The two functions below reproduce what PersonalSkillEntry.totalXP holds
 * after all addSkillXP calls have run. Tests in
 * src/__tests__/lib/derive-skill-xp.test.ts assert functional parity with
 * the writer's accumulation logic.
 */

import type { GameEvent } from '../../types/event';

/**
 * Scan `events` once and return a Map from skill name → total accumulated XP.
 * Only `skill.xp.v2` events contribute; all others are skipped.
 *
 * O(n) in the number of events. Call once and reuse the map for multiple
 * skill lookups (e.g. compute outside a render loop, or memoize in a
 * component).
 */
export function deriveSkillXPMap(events: GameEvent[]): Map<string, number> {
    const map = new Map<string, number>();
    for (const e of events) {
        if (e.type !== 'skill.xp.v2') continue;
        const { skill, xp } = (e.details ?? {}) as { skill?: unknown; xp?: unknown };
        if (typeof skill !== 'string' || skill.length === 0) continue;
        if (typeof xp !== 'number') continue;
        map.set(skill, (map.get(skill) ?? 0) + xp);
    }
    return map;
}

/**
 * Convenience wrapper: returns the total XP for a single skill name.
 * Returns 0 if the skill has no `skill.xp.v2` events.
 *
 * Prefer `deriveSkillXPMap` when you need totals for more than one skill
 * in the same call site, to avoid scanning the events array twice.
 */
export function deriveSkillTotalXP(events: GameEvent[], skillName: string): number {
    return deriveSkillXPMap(events).get(skillName) ?? 0;
}
