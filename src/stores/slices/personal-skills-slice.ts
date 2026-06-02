/**
 * Personal Skills Slice — registry of user-defined skills (capped at 12)
 *
 * The personal skills registry is the post-redesign replacement for the legacy
 * fixed Skills tree. Each entry tracks cumulative XP for a user-or-classifier
 * named skill. Quests classify into 1–3 personal skills; tasks credit XP
 * through their parent quest via `addSkillXP`.
 *
 * Task 2 implements the credit path (`addSkillXP`) plus stub methods for the
 * maintenance ops that Task 3 will fill in.
 */

import type { PersonalSkillEntry } from '../../types/game-data';
import type { SliceCreator } from '../game-store-types';
import { classifySkillToValue } from '../../lib/skill-value-classifier';
import { deriveSkillXPMap } from '../../lib/skills/derive-skill-xp';

/** Hard cap on registry size — enforced by `addSkillXP` and `ensureSkill`. */
export const SKILL_REGISTRY_CAP = 12;

/** Bump to force a one-time re-run of the valueTag backfill on next load. */
export const CURRENT_VALUE_TAGS_BACKFILL_VERSION = 2;

export interface PersonalSkillsSlice {
    addSkillXP: (skillName: string, xp: number, ctx: { taskId: string; questId?: string }) => void;
    ensureSkill: (name: string, emoji?: string) => boolean;
    mergeSkills: (from: string, into: string) => void;
    renameSkill: (oldName: string, newName: string) => void;
    removeSkill: (name: string) => void;
    resetRegistry: () => void;
    markBackfillDone: () => void;
    /** Fills `valueTag` on untagged registry entries. Version-gated re-runs after classifier updates. */
    backfillValueTags: () => void;
}

export const createPersonalSkillsSlice: SliceCreator<PersonalSkillsSlice> = (set, get) => {
    // Per-slice-instance: tracks which skill names already warned about a
    // missing valueTag this session, so legacy untagged skills don't spam
    // the console on every XP credit.
    const warnedMissingTag = new Set<string>();

    return ({
    addSkillXP: (skillName, xp, ctx) => {
        // Bad-input guard — silently no-op on empty name or non-positive XP.
        if (!skillName || skillName.trim().length === 0) return;
        if (!Number.isFinite(xp) || xp <= 0) return;

        const current = get().profile.skills ?? { registry: [] };
        const registry = current.registry ?? [];
        const existing = registry.find((s) => s.name === skillName);

        // totalXP is no longer stored — it is derived from skill.xp.v2 events on
        // read (deriveSkillXPMap). The registry only needs the entry to exist;
        // the XP itself lives in the event emitted below.
        if (!existing) {
            if (registry.length >= SKILL_REGISTRY_CAP) {
                console.warn(
                    `[addSkillXP] registry at cap (${SKILL_REGISTRY_CAP}); skipping new skill "${skillName}"`
                );
                return;
            }

            const valueTag = classifySkillToValue(skillName);
            const newEntry: PersonalSkillEntry = {
                name: skillName,
                createdAt: new Date().toISOString(),
                ...(valueTag ? { valueTag } : {}),
            };

            set((state) => ({
                profile: {
                    ...state.profile,
                    skills: {
                        ...state.profile.skills,
                        registry: [...(state.profile.skills?.registry ?? []), newEntry],
                    },
                },
            }));
        }

        // Look up the (possibly newly-created) entry's valueTag so the event
        // carries the top-level rollup needed by the Reflection value charts.
        // Missing tags are not fatal: emit without `value` and warn so the
        // backfill / classify-at-creation paths can catch the gap later.
        const finalEntry = (get().profile.skills?.registry ?? []).find(
            (s) => s.name === skillName,
        );
        const valueTag = finalEntry?.valueTag;
        if (!valueTag && !warnedMissingTag.has(skillName)) {
            warnedMissingTag.add(skillName);
            console.warn(
                `[addSkillXP] skill "${skillName}" has no valueTag; emitting event without details.value`,
            );
        }

        // Emit the v2 skill XP event for both new and existing credit paths.
        get().createEvent({
            type: 'skill.xp.v2',
            entity: { type: 'task', id: ctx.taskId, name: '' },
            details: {
                skill: skillName,
                xp,
                questId: ctx.questId,
                ...(valueTag ? { value: valueTag } : {}),
            },
        });
    },

    ensureSkill: (name, emoji) => {
        if (!name || name.trim().length === 0) return false;
        const registry = get().profile.skills?.registry ?? [];
        if (registry.some((s) => s.name === name)) return true;
        if (registry.length >= SKILL_REGISTRY_CAP) return false;

        const valueTag = classifySkillToValue(name);
        const newEntry: PersonalSkillEntry = {
            name,
            createdAt: new Date().toISOString(),
            ...(emoji ? { emoji } : {}),
            ...(valueTag ? { valueTag } : {}),
        };

        set((state) => ({
            profile: {
                ...state.profile,
                skills: {
                    ...state.profile.skills,
                    registry: [...(state.profile.skills?.registry ?? []), newEntry],
                },
            },
        }));
        return true;
    },

    // totalXP is now derived from skill.xp.v2 events. Merging `from` into `into`
    // drops `from`'s registry entry, so we emit a transfer event crediting `into`
    // with `from`'s derived total — otherwise the merged XP would vanish (its
    // events remain keyed to `from`, which no longer resolves to a registry entry).
    mergeSkills: (from, into) => {
        if (from === into) return;
        const reg = get().profile.skills?.registry ?? [];
        const fromEntry = reg.find((s) => s.name === from);
        if (!fromEntry || !reg.some((s) => s.name === into)) return;

        // Compute `from`'s current derived total before dropping its entry.
        const fromXP = deriveSkillXPMap(get().execution.events).get(from) ?? 0;

        set((state) => ({
            profile: {
                ...state.profile,
                skills: {
                    ...state.profile.skills,
                    registry: (state.profile.skills?.registry ?? []).filter((s) => s.name !== from),
                },
            },
        }));

        if (fromXP > 0) {
            const intoEntry = (get().profile.skills?.registry ?? []).find((s) => s.name === into);
            const valueTag = intoEntry?.valueTag;
            get().createEvent({
                type: 'skill.xp.v2',
                entity: { type: 'skill', id: into, name: into },
                details: {
                    skill: into,
                    xp: fromXP,
                    ...(valueTag ? { value: valueTag } : {}),
                },
            });
        }
    },

    // totalXP is derived from skill.xp.v2 events keyed by `details.skill`, so a
    // rename must rewrite the historical events too — else the renamed skill's
    // derived total drops to 0 (events still keyed to oldName).
    renameSkill: (oldName, newName) => {
        if (!oldName || !newName) return;
        if (oldName.trim().length === 0 || newName.trim().length === 0) return;
        if (oldName === newName) return;
        const registry = get().profile.skills?.registry ?? [];
        if (registry.some((s) => s.name === newName)) return; // collision: refuse

        set((state) => ({
            profile: {
                ...state.profile,
                skills: {
                    ...state.profile.skills,
                    registry: (state.profile.skills?.registry ?? []).map((s) =>
                        s.name === oldName ? { ...s, name: newName } : s
                    ),
                },
            },
            execution: {
                ...state.execution,
                events: state.execution.events.map((event) => {
                    if (event.type !== 'skill.xp.v2') return event;
                    if ((event.details as { skill?: unknown })?.skill !== oldName) return event;
                    return { ...event, details: { ...event.details, skill: newName } };
                }),
            },
        }));
    },

    removeSkill: (name) => {
        set((state) => ({
            profile: {
                ...state.profile,
                skills: {
                    ...state.profile.skills,
                    registry: (state.profile.skills?.registry ?? []).filter(
                        (s) => s.name !== name
                    ),
                },
            },
        }));
    },

    resetRegistry: () => {
        set((state) => ({
            profile: {
                ...state.profile,
                skills: {
                    ...state.profile.skills,
                    registry: [],
                },
            },
        }));
    },

    markBackfillDone: () => {
        set((state) => ({
            profile: {
                ...state.profile,
                skills: {
                    ...state.profile.skills,
                    legacyArchived: true,
                },
            },
        }));
    },

    backfillValueTags: () => {
        const current = get().profile.skills;
        if ((current?.valueTagsBackfillVersion ?? 0) >= CURRENT_VALUE_TAGS_BACKFILL_VERSION) return;

        const registry = current?.registry ?? [];
        const updated = registry.map((entry) => {
            if (entry.valueTag) return entry;
            const valueTag = classifySkillToValue(entry.name);
            return valueTag ? { ...entry, valueTag } : entry;
        });

        set((state) => ({
            profile: {
                ...state.profile,
                skills: {
                    ...state.profile.skills,
                    registry: updated,
                    valueTagsBackfillVersion: CURRENT_VALUE_TAGS_BACKFILL_VERSION,
                },
            },
        }));
    },
});
};
