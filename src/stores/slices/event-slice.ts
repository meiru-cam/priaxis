/**
 * Event Slice - Event creation and analysis
 */

import type { GameEvent, CreateEventParams } from '../../types/event';
import type { SliceCreator } from '../game-store-types';
import { createPrefixedId } from '../../lib/id';

const generateId = (prefix: string) => createPrefixedId(prefix, 9);

export const MAX_EVENTS = 2000;

/**
 * Cap the shared event log without evicting `skill.xp.v2` credits. Lifetime
 * per-skill totalXP is derived on read by summing those events, so dropping the
 * oldest ones (as a plain `slice(-MAX_EVENTS)` would) makes lifetime totals
 * silently plateau and then decline on long-lived accounts. We instead drop the
 * oldest NON-XP events first, preserving every XP credit and chronological order.
 * XP events are low-frequency, so the log stays effectively bounded.
 */
export function capEvents(events: GameEvent[], max = MAX_EVENTS): GameEvent[] {
    if (events.length <= max) return events;
    let overflow = events.length - max;
    const kept: GameEvent[] = [];
    for (const e of events) {
        if (overflow > 0 && e.type !== 'skill.xp.v2') {
            overflow--;
            continue;
        }
        kept.push(e);
    }
    return kept;
}

export const createEventSlice: SliceCreator = (set) => ({
    createEvent: (params: CreateEventParams) => {
        const event: GameEvent = {
            id: generateId('evt'),
            type: params.type,
            timestamp: new Date().toISOString(),
            entity: params.entity,
            details: params.details || {},
            relations: {
                causes: [],
                causedBy: params.parentEventId ? [params.parentEventId] : [],
                subevents: [],
                parentEvent: params.parentEventId || null,
                before: [],
                after: [],
                concurrent: [],
            },
            analysis: null,
        };

        set((state) => ({
            execution: { ...state.execution, events: capEvents([...state.execution.events, event]) },
        }));

        return event;
    },

    updateEventAnalysis: (eventId: string, analysis: GameEvent['analysis']) => {
        set((state) => ({
            execution: {
                ...state.execution,
                events: state.execution.events.map((event) =>
                    event.id === eventId ? { ...event, analysis } : event
                ),
            },
        }));
    },

    backfillEventValueTags: () => {
        set((state) => {
            const registry = state.profile.skills?.registry ?? [];
            const tagByName = new Map<string, string>();
            for (const entry of registry) {
                if (entry.valueTag) tagByName.set(entry.name, entry.valueTag);
            }

            let changed = false;
            const nextEvents = state.execution.events.map((event) => {
                if (event.type !== 'skill.xp.v2') return event;
                const skillName = (event.details as { skill?: unknown })?.skill;
                if (typeof skillName !== 'string') return event;
                const tag = tagByName.get(skillName);
                if (!tag) return event;
                const currentValue = (event.details as { value?: unknown }).value;
                if (currentValue === tag) return event;
                changed = true;
                return { ...event, details: { ...event.details, value: tag } };
            });

            return changed ? { execution: { ...state.execution, events: nextEvents } } : {};
        });
    },
});
