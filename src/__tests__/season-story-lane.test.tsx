import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { solarizedLight } from '../styles/theme';
import { SeasonStoryLane } from '../features/season/components/SeasonStoryLane';

const mkSeason = (overrides: any = {}) => ({
  id: 's1', name: 'Career Ladder', values: ['career'], status: 'active',
  startDate: '2026-01-01', endDate: '2026-12-31', ...overrides,
});
const mkQuest = (n: number, overrides: any = {}) => ({
  id: `q${n}`, title: `Quest ${n}`, status: 'active', progress: 0,
  createdAt: '2026-01-01', ...overrides,
});

function renderLane(seasonOverrides: any = {}, questCount = 3, questOverrides: any[] = []) {
  const season = mkSeason(seasonOverrides);
  const quests = Array.from({ length: questCount }, (_, i) =>
    mkQuest(i + 1, questOverrides[i] || {}));
  return render(
    <ThemeProvider theme={solarizedLight}>
      <SeasonStoryLane season={season as any} quests={quests as any} linkedTasksByQuest={{}} />
    </ThemeProvider>,
  );
}

describe('SeasonStoryLane', () => {
  it('renders the season title', () => {
    renderLane();
    expect(screen.getByText('Career Ladder')).toBeInTheDocument();
  });

  it('renders all quest nodes when count <= window', () => {
    renderLane({}, 4);
    expect(screen.getByText('Quest 1')).toBeInTheDocument();
    expect(screen.getByText('Quest 4')).toBeInTheDocument();
  });

  it('shows pagination controls when count > 6', () => {
    renderLane({}, 9);
    expect(screen.getByLabelText(/next page/i)).toBeInTheDocument();
  });

  it('hides pagination when count = 6', () => {
    renderLane({}, 6);
    expect(screen.queryByLabelText(/next page/i)).not.toBeInTheDocument();
  });

  it('paused season renders dimmed', () => {
    const { container } = renderLane({ status: 'paused' });
    const lane = container.querySelector('[data-lane-status="paused"]');
    expect(lane).toBeInTheDocument();
  });

  it('clicking active node opens tasks panel', () => {
    const quests = [mkQuest(1, { status: 'active' })];
    render(
      <ThemeProvider theme={solarizedLight}>
        <SeasonStoryLane
          season={mkSeason() as any}
          quests={quests as any}
          linkedTasksByQuest={{ q1: [{ id: 't1', name: 'task A' } as any] }}
        />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText('Quest 1'));
    expect(screen.getByText('task A')).toBeInTheDocument();
  });

  it('clicking same node twice closes the panel', () => {
    const quests = [mkQuest(1, { status: 'active' })];
    render(
      <ThemeProvider theme={solarizedLight}>
        <SeasonStoryLane
          season={mkSeason() as any}
          quests={quests as any}
          linkedTasksByQuest={{ q1: [{ id: 't1', name: 'task A' } as any] }}
        />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText('Quest 1'));
    fireEvent.click(screen.getByText('Quest 1'));
    expect(screen.queryByText('task A')).not.toBeInTheDocument();
  });
});
