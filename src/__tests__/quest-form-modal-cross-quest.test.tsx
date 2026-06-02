import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { QuestFormModal } from '../features/quest/components/QuestFormModal';
import { solarizedDark } from '../styles/theme';
import type { MainQuest } from '../types/task';

function makeQuest(overrides: Partial<MainQuest> = {}): MainQuest {
  return {
    id: 'q-default',
    title: 'Default',
    status: 'active',
    progress: 0,
    important: false,
    progressType: 'percentage',
    createdAt: '2026-01-01T00:00:00Z',
    definitionOfDone: '',
    ...overrides,
  };
}

const QUEST_A = makeQuest({
  id: 'q-a',
  title: 'Quest A',
  definitionOfDone: '- Task X\n- Task Y',
});
const QUEST_B = makeQuest({
  id: 'q-b',
  title: 'Quest B',
  definitionOfDone: '- Task Z',
});

// Harness mirrors QuestPage's contract:
//   - <QuestFormModal key={editingQuest?.id ?? 'new'}>
//   - onClose clears editingQuest
// Test driver uses on-page buttons (so state updates are wrapped in
// React's event-handler batching naturally — no manual act()).
function Harness({
  onSubmitSpy,
}: {
  onSubmitSpy: (data: Partial<MainQuest>) => void;
}) {
  const [editingQuest, setEditingQuest] = useState<MainQuest | null>(QUEST_A);
  const [isOpen, setIsOpen] = useState(true);
  return (
    <ThemeProvider theme={solarizedDark}>
      <button data-testid="drive-close" onClick={() => { setIsOpen(false); setEditingQuest(null); }}>
        close
      </button>
      <button data-testid="drive-open-b" onClick={() => { setEditingQuest(QUEST_B); setIsOpen(true); }}>
        open B
      </button>
      <QuestFormModal
        key={editingQuest?.id ?? 'new'}
        isOpen={isOpen}
        onClose={() => {
          setIsOpen(false);
          setEditingQuest(null);
        }}
        onSubmit={onSubmitSpy}
        quest={editingQuest}
        seasons={[]}
      />
    </ThemeProvider>
  );
}

describe('QuestFormModal — cross-quest edit (regression for #60)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("does not leak Quest A's DoD into Quest B when editing B after closing A", async () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmitSpy={onSubmit} />);

    // Quest A opens with its DoD items visible.
    expect(screen.getByDisplayValue('Task X')).toBeTruthy();
    expect(screen.getByDisplayValue('Task Y')).toBeTruthy();

    // Close the modal (clean).
    fireEvent.click(screen.getByTestId('drive-close'));

    // Reopen on Quest B.
    fireEvent.click(screen.getByTestId('drive-open-b'));

    // The DoD field must show ONLY Quest B's item.
    expect(screen.getByDisplayValue('Task Z')).toBeTruthy();
    expect(screen.queryByDisplayValue('Task X')).toBeNull();
    expect(screen.queryByDisplayValue('Task Y')).toBeNull();

    // Saving the form must serialize Quest B's DoD, not Quest A's.
    // (fireEvent.click on a submit button doesn't always reach the form's
    // onSubmit in JSDOM; submit the form element directly.)
    const titleInput = screen.getByDisplayValue('Quest B');
    const formEl = titleInput.closest('form');
    expect(formEl).not.toBeNull();
    fireEvent.submit(formEl!);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const submitted = onSubmit.mock.calls[0][0] as Partial<MainQuest>;
    expect(submitted.definitionOfDone).toBe('- Task Z');
    expect(submitted.title).toBe('Quest B');
  });

  it('does not retain edited dodItems from Quest A when switching to Quest B', async () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmitSpy={onSubmit} />);

    // Expand A's DoD field array so RHF's useFieldArray internal state grows.
    const addBtn = screen.getAllByRole('button').find((b) => /\+/.test(b.textContent ?? ''));
    if (addBtn) {
      fireEvent.click(addBtn);
      fireEvent.click(addBtn);
    }

    fireEvent.click(screen.getByTestId('drive-close'));
    fireEvent.click(screen.getByTestId('drive-open-b'));

    expect(screen.getByDisplayValue('Task Z')).toBeTruthy();
    expect(screen.queryByDisplayValue('Task X')).toBeNull();
    expect(screen.queryByDisplayValue('Task Y')).toBeNull();

    const dodInputs = screen
      .getAllByRole('textbox')
      .filter((el) => ((el as HTMLInputElement).id ?? '').startsWith('quest-dod-'));
    expect(dodInputs.length).toBe(1);
  });
});
