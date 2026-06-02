import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { MemoryRouter } from 'react-router-dom';
import { DailyPage } from '../features/daily/DailyPage';
import { useGameStore } from '../stores/game-store';
import { toDateKey } from '../stores/helpers/date-utils';
import { useUIStore } from '../stores/ui-store';
import { solarizedLight } from '../styles/theme';
import type { ArchivedTask, CustomTask, MainQuest, Season } from '../types/task';

const initial = useGameStore.getState();

function makeSeason(overrides: Partial<Season> = {}): Season {
  return {
    id: 'season-test',
    name: 'Test Season',
    description: '',
    category: 'career',
    values: ['career'],
    status: 'active',
    startDate: '2026-01-01',
    level: 1,
    experience: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as Season;
}

function makeQuest(overrides: Partial<MainQuest> = {}): MainQuest {
  return {
    id: 'quest-test',
    title: 'Test Quest',
    status: 'active',
    progress: 0,
    progressType: 'percentage',
    important: false,
    seasonId: 'season-test',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  } as MainQuest;
}

function makeTask(overrides: Partial<CustomTask> = {}): CustomTask {
  return {
    id: 'task-test',
    name: 'Test Task',
    completed: false,
    status: 'todo',
    createdAt: '2026-01-01T00:00:00.000Z',
    linkType: 'mainQuest',
    linkedMainQuestId: 'quest-test',
    important: false,
    effort: 'quick',
    taskType: 'tax',
    ...overrides,
  };
}

function makeArchivedTask(overrides: Partial<ArchivedTask> = {}): ArchivedTask {
  return {
    ...makeTask(overrides),
    archivedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function renderDailyPage() {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  return render(
    <MemoryRouter>
      <ThemeProvider theme={solarizedLight}>
        <DailyPage />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('DailyPage paused quest task filtering', () => {
  it('does not show tasks linked to paused quests in daily task lists', () => {
    const activeQuest = makeQuest({ id: 'quest-active', title: 'Active Quest', status: 'active' });
    const pausedQuest = makeQuest({ id: 'quest-paused', title: 'Paused Quest', status: 'paused' });
    const activeTask = makeTask({
      id: 'task-active',
      name: 'Visible active quest task',
      linkedMainQuestId: activeQuest.id,
    });
    const pausedTask = makeTask({
      id: 'task-paused',
      name: 'Hidden paused quest task',
      linkedMainQuestId: pausedQuest.id,
    });

    useGameStore.setState({
      ...initial,
      entities: {
        ...initial.entities,
        seasons: [makeSeason()],
        quests: [activeQuest, pausedQuest],
        tasks: [activeTask, pausedTask],
      },
      archive: {
        ...initial.archive,
        tasks: [],
      },
      recurring: {
        ...initial.recurring,
        habits: [],
      },
    });

    renderDailyPage();

    expect(screen.getByText('Visible active quest task')).toBeInTheDocument();
    expect(screen.queryByText('Hidden paused quest task')).not.toBeInTheDocument();
  });

  it('excludes paused quest tasks from the Today stats cards', () => {
    const todayKey = toDateKey(new Date());
    const activeQuest = makeQuest({ id: 'quest-active', title: 'Active Quest', status: 'active' });
    const pausedQuest = makeQuest({ id: 'quest-paused', title: 'Paused Quest', status: 'paused' });

    useGameStore.setState({
      ...initial,
      entities: {
        ...initial.entities,
        seasons: [makeSeason()],
        quests: [activeQuest, pausedQuest],
        tasks: [],
      },
      archive: {
        ...initial.archive,
        tasks: [
          makeArchivedTask({
            id: 'task-active-done',
            name: 'Active completed today',
            linkedMainQuestId: activeQuest.id,
            completed: true,
            status: 'completed',
            completedAt: `${todayKey}T10:00:00.000Z`,
            archivedAt: `${todayKey}T10:05:00.000Z`,
          }),
          makeArchivedTask({
            id: 'task-paused-done',
            name: 'Paused completed today',
            linkedMainQuestId: pausedQuest.id,
            completed: true,
            status: 'completed',
            completedAt: `${todayKey}T11:00:00.000Z`,
            archivedAt: `${todayKey}T11:05:00.000Z`,
          }),
        ],
      },
      recurring: {
        ...initial.recurring,
        habits: [],
      },
    });

    renderDailyPage();

    expect(screen.getByText('Active Quests').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByText('Tasks Done · Today').nextElementSibling).toHaveTextContent('1 / 1');
  });
});

describe('DailyPage task view preference', () => {
  it('keeps the last selected Today tasks view after remounting the page', () => {
    useGameStore.setState({
      ...initial,
      entities: {
        ...initial.entities,
        seasons: [makeSeason()],
        quests: [makeQuest({ id: 'quest-active' })],
        tasks: [makeTask({ id: 'task-active', name: 'Persisted view task', linkedMainQuestId: 'quest-active' })],
      },
      archive: {
        ...initial.archive,
        tasks: [],
      },
      recurring: {
        ...initial.recurring,
        habits: [],
      },
    });

    const { unmount } = renderDailyPage();
    expect(screen.getByRole('heading', { name: /eisenhower matrix/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /list/i }));
    expect(useUIStore.getState().taskViewMode).toBe('list');
    expect(screen.queryByRole('heading', { name: /eisenhower matrix/i })).not.toBeInTheDocument();

    unmount();
    renderDailyPage();

    expect(useUIStore.getState().taskViewMode).toBe('list');
    expect(screen.queryByRole('heading', { name: /eisenhower matrix/i })).not.toBeInTheDocument();
  });
});
