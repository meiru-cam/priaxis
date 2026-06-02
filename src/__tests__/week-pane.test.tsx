import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { MemoryRouter } from 'react-router-dom';
import { solarizedLight } from '../styles/theme';
import { WeekPane } from '../features/reflection/panes/WeekPane';
import { useJournalStore } from '../stores/journal-store';
import { useGameStore } from '../stores/game-store';
import { usePomodoroStore } from '../stores/pomodoro-store';

const initial = useJournalStore.getState();
const initialGame = useGameStore.getState();
const initialPomo = usePomodoroStore.getState();

beforeEach(() => {
  useJournalStore.setState(initial);
  useGameStore.setState(initialGame);
  usePomodoroStore.setState(initialPomo);
});

function renderPane() {
  return render(
    <MemoryRouter>
      <ThemeProvider theme={solarizedLight}>
        <WeekPane dateKey="2026-W19" onPrev={vi.fn()} onNext={vi.fn()} onDayTileClick={vi.fn()} />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('WeekPane', () => {
  it('renders 7 day tiles for the week', () => {
    renderPane();
    expect(screen.getAllByTestId(/day-tile-/)).toHaveLength(7);
  });

  it('renders the stat strip with 6 cells', () => {
    renderPane();
    expect(screen.getByText(/tasks done/i)).toBeInTheDocument();
    expect(screen.getByText(/active days/i)).toBeInTheDocument();
    expect(screen.getByText(/quests advanced/i)).toBeInTheDocument();
    expect(screen.getByText(/avg mood/i)).toBeInTheDocument();
  });

  it('clicking a day tile fires onDayTileClick with the dateKey', () => {
    const onClick = vi.fn();
    render(
      <MemoryRouter>
        <ThemeProvider theme={solarizedLight}>
          <WeekPane dateKey="2026-W19" onPrev={vi.fn()} onNext={vi.fn()} onDayTileClick={onClick} />
        </ThemeProvider>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByTestId('day-tile-2026-05-04')); // Monday of W19
    expect(onClick).toHaveBeenCalledWith('2026-05-04');
  });

  it('shows an "empty" state on a day with no Review.day entry', () => {
    renderPane();
    expect(screen.getAllByText(/no entry yet/i).length).toBeGreaterThan(0);
  });

  it('falls back to task.pomodoroCount when dailyHistory is empty', () => {
    // Reproduces the post-2026-05-13 dailyHistory bug: tasks completed this
    // week have real pomos on them, but dailyHistory is empty (feature shipped
    // mid-week / stale-bundle race). Weekly stat must still count them.
    useGameStore.setState({
      ...initialGame,
      entities: { ...initialGame.entities, tasks: [] },
      archive: {
        ...initialGame.archive,
        tasks: [
          {
            // Monday of W19 = 2026-05-04. Use noon UTC to avoid TZ edge.
            id: 't1',
            name: 'fallback task A',
            status: 'completed',
            completedAt: '2026-05-04T12:00:00.000Z',
            pomodoroCount: 2,
            createdAt: '2026-05-04T10:00:00.000Z',
          },
          {
            id: 't2',
            name: 'fallback task B',
            status: 'completed',
            completedAt: '2026-05-06T12:00:00.000Z',
            pomodoroCount: 1,
            createdAt: '2026-05-06T10:00:00.000Z',
          },
        ] as unknown as typeof initialGame.archive.tasks,
      },
    });
    usePomodoroStore.setState({
      ...initialPomo,
      completedToday: 0,
      dailyHistory: {},
    });
    renderPane();
    // Weekly Focus stat should read 3 (2 + 1) from task fallback.
    const focusValue = screen
      .getByText(/focus/i)
      .parentElement?.querySelector('.value');
    expect(focusValue?.textContent).toBe('3');
  });

  it('prefers dailyHistory over task fallback when dailyHistory is larger', () => {
    // dailyHistory counts free-form pomos too, so when it's >= the task sum
    // we must keep the dailyHistory value, not undershoot to task-only count.
    useGameStore.setState({
      ...initialGame,
      entities: { ...initialGame.entities, tasks: [] },
      archive: {
        ...initialGame.archive,
        tasks: [
          {
            id: 't1',
            name: 'task with one linked pomo',
            status: 'completed',
            completedAt: '2026-05-04T12:00:00.000Z',
            pomodoroCount: 1,
            createdAt: '2026-05-04T10:00:00.000Z',
          },
        ] as unknown as typeof initialGame.archive.tasks,
      },
    });
    usePomodoroStore.setState({
      ...initialPomo,
      completedToday: 0,
      // 4 total pomos on 2026-05-04: 1 linked + 3 free-form.
      dailyHistory: { '2026-05-04': 4 },
    });
    renderPane();
    const focusValue = screen
      .getByText(/focus/i)
      .parentElement?.querySelector('.value');
    expect(focusValue?.textContent).toBe('4');
  });

  it('shows mood pill on a day that has a Review', () => {
    useJournalStore.setState({
      ...initial,
      reviews: {
        ...initial.reviews,
        day: [
          {
            id: 'd1',
            period: 'day',
            dateKey: '2026-05-04',
            createdAt: '',
            updatedAt: '',
            successes: [{ content: 'Shipped audit' }],
            gratitude: [],
            adventures: [],
            excitements: [],
            mood: 'great',
          },
        ],
      },
    });
    renderPane();
    const tile = screen.getByTestId('day-tile-2026-05-04');
    expect(tile.textContent).toMatch(/shipped audit/i);
  });
});
