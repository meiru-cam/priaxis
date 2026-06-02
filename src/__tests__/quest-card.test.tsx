import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { QuestCard } from '../features/quest/components/QuestCard';
import { solarizedDark } from '../styles/theme';
import type { MainQuest, CustomTask, Season } from '../types/task';
import { getEffectiveSeasonStatus } from '../lib/hierarchy-status';

function makeQuest(overrides: Partial<MainQuest> = {}): MainQuest {
  return {
    id: 'q1',
    title: 'Test Quest',
    status: 'active',
    progress: 0,
    important: false,
    progressType: 'percentage',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeTask(overrides: Partial<CustomTask> = {}): CustomTask {
  return {
    id: 't1',
    name: 'Test Task',
    completed: false,
    status: 'todo',
    linkType: 'none',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  } as CustomTask;
}

function setup(props: Partial<React.ComponentProps<typeof QuestCard>> = {}) {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  const onStatusChange = vi.fn();
  const onAddTask = vi.fn();
  const onUpdateImportance = vi.fn();
  const onUpdateLinkedSeason = vi.fn();
  render(
    <ThemeProvider theme={solarizedDark}>
      <QuestCard
        quest={makeQuest()}
        onEdit={onEdit}
        onDelete={onDelete}
        onStatusChange={onStatusChange}
        onAddTask={onAddTask}
        onUpdateImportance={onUpdateImportance}
        onUpdateLinkedSeason={onUpdateLinkedSeason}
        {...props}
      />
    </ThemeProvider>,
  );
  return { onEdit, onDelete, onStatusChange, onAddTask, onUpdateImportance, onUpdateLinkedSeason };
}

describe('QuestCard — content', () => {
  it('renders the title', () => {
    setup({ quest: makeQuest({ title: 'Save for emergency fund' }) });
    expect(screen.getByText('Save for emergency fund')).toBeInTheDocument();
  });

  it('renders the reward when set', () => {
    setup({ quest: makeQuest({ reward: 'Buy a coffee' }) });
    expect(screen.getByText(/Buy a coffee/)).toBeInTheDocument();
  });

  it('shows count badge when linked tasks present', () => {
    setup({
      quest: makeQuest(),
      linkedTasks: [
        makeTask({ id: 't1', completed: true }),
        makeTask({ id: 't2', completed: false }),
        makeTask({ id: 't3', completed: false }),
      ],
    });
    expect(screen.getByText('1/3')).toBeInTheDocument();
  });
});

describe('QuestCard — interactions', () => {
  it('opens edit when title clicked', () => {
    const { onEdit } = setup();
    fireEvent.click(screen.getByText('Test Quest'));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('toggles importance when star button clicked', () => {
    const { onUpdateImportance } = setup({ quest: makeQuest({ id: 'q1', important: false }) });
    // The importance toggle button uses an aria-label from t('quest.importance.must'|'optional')
    // Find it by querying for the importance badge's interactive parent (a button)
    const importanceButton = screen.getAllByRole('button').find((b) =>
      b.getAttribute('aria-label')?.toLowerCase().match(/must|optional|important/i)
    );
    expect(importanceButton).toBeDefined();
    fireEvent.click(importanceButton!);
    expect(onUpdateImportance).toHaveBeenCalledWith('q1', true);
  });

  it('fires onDelete when trash icon clicked', () => {
    const { onDelete, onEdit } = setup();
    // Delete button has aria-label from t('quest.delete_btn')
    const buttons = screen.getAllByRole('button');
    const deleteBtn = buttons.find((b) => b.getAttribute('aria-label')?.toLowerCase().match(/delete/));
    expect(deleteBtn).toBeDefined();
    fireEvent.click(deleteBtn!);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('fires onStatusChange(paused) when pause icon clicked', () => {
    const { onStatusChange } = setup({ quest: makeQuest({ status: 'active', progress: 30 }) });
    const buttons = screen.getAllByRole('button');
    const pauseBtn = buttons.find((b) => b.getAttribute('aria-label')?.toLowerCase().match(/pause/));
    expect(pauseBtn).toBeDefined();
    fireEvent.click(pauseBtn!);
    expect(onStatusChange).toHaveBeenCalledWith('q1', 'paused');
  });

  it('does NOT show complete icon when progress < 100', () => {
    setup({ quest: makeQuest({ progress: 50 }) });
    const buttons = screen.getAllByRole('button');
    const completeBtn = buttons.find((b) => b.getAttribute('aria-label')?.toLowerCase().match(/^complete$/));
    expect(completeBtn).toBeUndefined();
  });

  it('shows complete icon at 100% and fires onStatusChange(completed)', () => {
    const { onStatusChange } = setup({ quest: makeQuest({ progress: 100 }) });
    const buttons = screen.getAllByRole('button');
    const completeBtn = buttons.find((b) => b.getAttribute('aria-label')?.toLowerCase().match(/^complete$/));
    expect(completeBtn).toBeDefined();
    fireEvent.click(completeBtn!);
    expect(onStatusChange).toHaveBeenCalledWith('q1', 'completed');
  });

  it('shows add-task icon when onAddTask provided and quest active', () => {
    setup({ quest: makeQuest({ status: 'active' }), onAddTask: vi.fn() });
    const buttons = screen.getAllByRole('button');
    const addTaskBtn = buttons.find((b) => b.getAttribute('aria-label')?.toLowerCase().match(/add.*task/));
    expect(addTaskBtn).toBeDefined();
  });
});

describe('QuestCard — linked task checkboxes', () => {
  it('renders task names with a clickable checkbox per task', () => {
    setup({
      quest: makeQuest(),
      linkedTasks: [makeTask({ id: 't1', name: 'Buy groceries' })],
    });
    expect(screen.getByText('Buy groceries')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Buy groceries' })).toBeInTheDocument();
  });

  it('shows up to 3 uncompleted tasks then overflow row', () => {
    const tasks = Array.from({ length: 5 }, (_, i) =>
      makeTask({ id: `t${i}`, name: `Task ${i + 1}`, completed: false })
    );
    setup({ quest: makeQuest(), linkedTasks: tasks });
    expect(screen.getByText('Task 1')).toBeInTheDocument();
    expect(screen.getByText('Task 3')).toBeInTheDocument();
    expect(screen.queryByText('Task 4')).not.toBeInTheDocument();
    // The "+N more" row uses ⋯ as a prefix; the rest is from t('quest.card.remaining_tasks')
    expect(screen.getByText(/⋯/)).toBeInTheDocument();
  });
});

describe('QuestCard — deadline', () => {
  it('shows OVERDUE label on past deadline', () => {
    setup({ quest: makeQuest({ deadline: '2020-01-01' }) });
    expect(screen.getByText(/OVERDUE/)).toBeInTheDocument();
  });
});

function makeSeason(overrides: Partial<Season> = {}): Season {
  return {
    id: 's-locked',
    name: 'Future Season',
    description: '',
    category: 'health',
    values: ['health'],
    status: 'active',
    startDate: '2099-06-01',
    level: 1,
    experience: 0,
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  } as Season;
}

describe('QuestCard — cascade-lock pill', () => {
  it('renders 🔒 {short date} when the parent season is locked', () => {
    const season = makeSeason({ id: 's-locked', startDate: '2099-06-01' });
    setup({
      quest: makeQuest({ seasonId: 's-locked' }),
      seasons: [season],
    });
    expect(getEffectiveSeasonStatus(season)).toBe('locked'); // sanity
    expect(screen.getByText(/🔒\s*Jun 1/)).toBeInTheDocument();
  });

  it('does NOT render the cascade pill when only the quest unlockTime is in the future', () => {
    const season = makeSeason({ id: 's-active', startDate: '2020-01-01' });
    setup({
      quest: makeQuest({ seasonId: 's-active', unlockTime: '2099-06-01' }),
      seasons: [season],
    });
    expect(screen.queryByText(/🔒\s*Jun 1/)).not.toBeInTheDocument();
  });

  it('does NOT render the cascade pill for an active quest', () => {
    const season = makeSeason({ id: 's-active', startDate: '2020-01-01' });
    setup({
      quest: makeQuest({ seasonId: 's-active' }),
      seasons: [season],
    });
    expect(screen.queryByText(/🔒/)).not.toBeInTheDocument();
  });
});
