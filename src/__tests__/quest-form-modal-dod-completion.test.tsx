import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { QuestFormModal } from '../features/quest/components/QuestFormModal';
import { solarizedDark } from '../styles/theme';
import type { MainQuest, CustomTask } from '../types/task';

function makeQuest(overrides: Partial<MainQuest> = {}): MainQuest {
  return {
    id: 'q-a',
    title: 'Quest A',
    status: 'active',
    progress: 0,
    important: false,
    progressType: 'percentage',
    createdAt: '2026-01-01T00:00:00Z',
    definitionOfDone: '- Task X\n- Task Y',
    ...overrides,
  };
}

function makeTask(overrides: Partial<CustomTask> = {}): CustomTask {
  return {
    id: 't-default',
    name: 'Task',
    completed: false,
    important: false,
    effort: 'quick',
    taskType: 'creative',
    status: 'todo',
    createdAt: '2026-01-01T00:00:00Z',
    linkType: 'mainQuest',
    linkedMainQuestId: 'q-a',
    ...overrides,
  };
}

function renderModal(linkedTasks: CustomTask[]) {
  render(
    <ThemeProvider theme={solarizedDark}>
      <QuestFormModal
        isOpen
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        quest={makeQuest()}
        seasons={[]}
        linkedTasks={linkedTasks}
      />
    </ThemeProvider>,
  );
}

describe('QuestFormModal — DoD Done section', () => {
  beforeEach(() => localStorage.clear());

  it('renders no Done section when there are no completed linked tasks', () => {
    renderModal([
      makeTask({ id: 't1', name: 'Task X', status: 'todo' }),
      makeTask({ id: 't2', name: 'Task Y', status: 'in_progress' }),
    ]);
    expect(screen.queryByText(/^Done \(/)).toBeNull();
  });

  it('lists a completed task no longer in the DoD under a Done section', () => {
    // Mirrors real data: a completed task is archived out of the DoD, so its
    // name is NOT among the active DoD rows. It should surface in "Done".
    renderModal([
      makeTask({ id: 't1', name: 'Task X', status: 'todo' }),
      makeTask({ id: 't2', name: 'Shipped thing', status: 'completed', completed: true }),
    ]);

    expect(screen.getByText('Done (1)')).toBeInTheDocument();
    const doneRow = screen.getByText('Shipped thing');
    expect(doneRow).toBeInTheDocument();
    expect(doneRow.closest('[data-done-task]')).not.toBeNull();
    // It must not also appear as an editable DoD input.
    expect(screen.queryByDisplayValue('Shipped thing')).toBeNull();
  });

  it('does not duplicate a completed task into Done when its name is still an active DoD row', () => {
    renderModal([
      makeTask({ id: 't1', name: 'Task X', status: 'completed', completed: true }),
    ]);
    // 'Task X' is an active DoD row → no Done section.
    expect(screen.queryByText(/^Done \(/)).toBeNull();
  });
});
