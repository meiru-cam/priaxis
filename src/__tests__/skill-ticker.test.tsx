/**
 * SkillTicker — weekly delta strip tests.
 *
 * Asserts that the ticker:
 *   - shows an empty state when nobody has earned skill XP this week,
 *   - reads `skill.xp.v2` events, sums per skill, sorts descending,
 *     hides skills with zero delta,
 *   - ignores events older than the 7-day cutoff.
 *
 * Pattern: import the real `useGameStore` and inject fixture state via
 * `useGameStore.setState(...)` (matches `task-slice-xp.test.ts` etc.).
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { solarizedLight } from '../styles/theme';
import { useGameStore } from '../stores/game-store';
import { SkillTicker } from '../features/season/components/SkillTicker';

const now = new Date('2026-05-10T12:00:00Z');
const initial = useGameStore.getState();

// Accepts the legacy flat shape { personalSkills, events } and writes it into
// the v23b nested clusters (profile.skills, execution.events) the store now uses.
function injectState(state: { personalSkills?: unknown; events?: unknown }) {
    useGameStore.setState((s) => ({
        ...s,
        ...(state.personalSkills !== undefined
            ? { profile: { ...s.profile, skills: state.personalSkills as typeof s.profile.skills } }
            : {}),
        ...(state.events !== undefined
            ? { execution: { ...s.execution, events: state.events as typeof s.execution.events } }
            : {}),
    }));
}

function renderTicker() {
    return render(
        <ThemeProvider theme={solarizedLight}>
            <SkillTicker now={now} />
        </ThemeProvider>,
    );
}

describe('SkillTicker', () => {
    beforeEach(() => {
        useGameStore.setState(initial);
    });

    it('renders empty state when registry is empty', () => {
        injectState({
            personalSkills: { registry: [] },
            events: [],
        });
        renderTicker();
        expect(screen.getByText(/skills will appear here/i)).toBeInTheDocument();
    });

    it('renders pills sorted by weekly delta descending', () => {
        const recent = '2026-05-08T12:00:00Z';
        injectState({
            personalSkills: {
                registry: [
                    { name: 'A', totalXP: 100, createdAt: '2026-01-01' },
                    { name: 'B', totalXP: 50, createdAt: '2026-01-01' },
                ],
            },
            events: [
                { type: 'skill.xp.v2', timestamp: recent, details: { skill: 'A', xp: 5 } },
                { type: 'skill.xp.v2', timestamp: recent, details: { skill: 'B', xp: 12 } },
                { type: 'skill.xp.v2', timestamp: recent, details: { skill: 'A', xp: 3 } },
            ],
        });
        renderTicker();
        const pills = screen.getAllByTestId('ticker-pill');
        expect(pills[0]).toHaveTextContent('B');
        expect(pills[0]).toHaveTextContent('+12');
        expect(pills[1]).toHaveTextContent('A');
        expect(pills[1]).toHaveTextContent('+8');
    });

    it('hides skills with zero delta this week', () => {
        injectState({
            personalSkills: {
                registry: [{ name: 'C', totalXP: 100, createdAt: '2026-01-01' }],
            },
            events: [],
        });
        renderTicker();
        expect(screen.queryByText('C')).not.toBeInTheDocument();
    });

    it('ignores events older than 7 days', () => {
        const old = '2026-04-01T12:00:00Z';
        injectState({
            personalSkills: {
                registry: [{ name: 'A', totalXP: 5, createdAt: '2026-01-01' }],
            },
            events: [
                { type: 'skill.xp.v2', timestamp: old, details: { skill: 'A', xp: 5 } },
            ],
        });
        renderTicker();
        expect(screen.queryByTestId('ticker-pill')).not.toBeInTheDocument();
    });
});
