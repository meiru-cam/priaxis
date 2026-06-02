/**
 * SkillTicker — compact strip showing weekly skill XP deltas.
 *
 * Reads `skill.xp.v2` events from the last 7 days, sums per skill, sorts
 * descending, and renders pills with the `+N` weekly delta. Skills with no
 * events in the window are hidden; when nothing has been earned recently the
 * strip falls back to an empty state.
 *
 * The `now` prop exists only to let tests inject a fixed reference time;
 * production callers should rely on the default (`new Date()` at render).
 */

import { useMemo } from 'react';
import styled from 'styled-components';
import { useGameStore } from '../../../stores';
import { selectPersonalSkills, selectEvents } from '../../../stores/selectors';
import { deriveSkillXPMap } from '../../../lib/skills/derive-skill-xp';

interface Props {
    /** Allow tests to inject a fixed now-time. Defaults to new Date() at render. */
    now?: Date;
}

const Strip = styled.div`
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 14px;
    background: ${({ theme }) => theme.colors.bg.tertiary};
    border: 1px solid ${({ theme }) => theme.colors.border.secondary};
    border-radius: 12px;
`;

const Label = styled.div`
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    font-weight: ${({ theme }) => theme.typography.weights.medium};
    line-height: 1;
    color: ${({ theme }) => theme.colors.accent.purple};
    letter-spacing: 0.02em;
`;

const Scroll = styled.div`
    display: flex;
    gap: 8px;
    overflow-x: auto;
    scrollbar-width: thin;
    &::-webkit-scrollbar {
        height: 4px;
    }
`;

const Pill = styled.span`
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    background: ${({ theme }) => theme.colors.bg.card};
    border: 1px solid ${({ theme }) => theme.colors.border.secondary};
    border-radius: 9999px;
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    font-weight: ${({ theme }) => theme.typography.weights.medium};
    line-height: 1;
    color: ${({ theme }) => theme.colors.text.primary};
    white-space: nowrap;
`;

const XP = styled.strong`
    color: ${({ theme }) => theme.colors.accent.green};
    font-weight: 600;
`;

const Empty = styled.div`
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    font-weight: ${({ theme }) => theme.typography.weights.normal};
    line-height: 1.4;
    color: ${({ theme }) => theme.colors.text.tertiary};
`;

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function SkillTicker({ now = new Date() }: Props) {
    const personalSkills = useGameStore(selectPersonalSkills);
    const registry = personalSkills?.registry || [];
    const events = useGameStore(selectEvents);

    const pills = useMemo(() => {
        const cutoff = new Date(now.getTime() - SEVEN_DAYS_MS).toISOString();
        const delta: Record<string, number> = {};
        for (const e of events) {
            if (e.type === 'skill.xp.v2' && e.timestamp >= cutoff) {
                const skill = e.details?.skill;
                const xp = e.details?.xp;
                if (typeof skill === 'string' && typeof xp === 'number') {
                    delta[skill] = (delta[skill] || 0) + xp;
                }
            }
        }
        const xpMap = deriveSkillXPMap(events);
        return Object.entries(delta)
            .filter(([, v]) => v > 0)
            .map(([name, weeklyXP]) => {
                const entry = registry.find((s: any) => s.name === name);
                return {
                    name,
                    weeklyXP,
                    totalXP: xpMap.get(name) ?? 0,
                    emoji: entry?.emoji,
                };
            })
            .sort((a, b) => b.weeklyXP - a.weeklyXP);
    }, [events, registry, now]);

    return (
        <Strip>
            <Label>Skills gained · this week</Label>
            {pills.length === 0 ? (
                <Empty>Skills will appear here as you finish tasks.</Empty>
            ) : (
                <Scroll>
                    {pills.map((p) => (
                        <Pill
                            key={p.name}
                            data-testid="ticker-pill"
                            title={`${p.name} · ${p.totalXP} lifetime`}
                        >
                            {p.emoji ? <span>{p.emoji}</span> : null}
                            {p.name}
                            <XP>+{p.weeklyXP}</XP>
                        </Pill>
                    ))}
                </Scroll>
            )}
        </Strip>
    );
}
