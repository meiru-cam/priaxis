import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { SeasonCard } from '../features/season/components/SeasonCard';
import { solarizedDark } from '../styles/theme';
import type { Season, MainQuest } from '../types/task';

// Local-anchored so getFullYear/Month/Date always read May 7 2026 regardless of timezone.
const FIXED_TODAY = new Date(2026, 4, 7);

function makeSeason(overrides: Partial<Season> = {}): Season {
  return {
    id: 's1', name: 'Test Season', category: 'career', values: ['career'],
    startDate: '2026-01-01', status: 'active',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeQuest(overrides: Partial<MainQuest> = {}): MainQuest {
  return {
    id: 'q1', title: 'Test Quest', seasonId: 's1', status: 'active',
    progress: 0, important: false, progressType: 'percentage',
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function setup(props: Partial<React.ComponentProps<typeof SeasonCard>> = {}) {
  const onOpenQuest = vi.fn();
  const onAddQuest = vi.fn();
  const onEditSeason = vi.fn();
  const onCompleteSeason = vi.fn();
  const onDeleteSeason = vi.fn();
  const onChangeEmoji = vi.fn();
  render(
    <ThemeProvider theme={solarizedDark}>
      <SeasonCard
        season={makeSeason()}
        quests={[]}
        categoryColor="#fb923c"
        categoryLabel="Career"
        today={FIXED_TODAY}
        onOpenQuest={onOpenQuest}
        onAddQuest={onAddQuest}
        onEditSeason={onEditSeason}
        onCompleteSeason={onCompleteSeason}
        onDeleteSeason={onDeleteSeason}
        onChangeEmoji={onChangeEmoji}
        {...props}
      />
    </ThemeProvider>,
  );
  return { onOpenQuest, onAddQuest, onEditSeason, onCompleteSeason, onDeleteSeason, onChangeEmoji };
}

describe('SeasonCard — content', () => {
  it('shows the season name', () => {
    setup({ season: makeSeason({ name: 'Viva' }) });
    expect(screen.getByText('Viva')).toBeInTheDocument();
  });

  it('shows the category label, not the raw value', () => {
    setup({ categoryLabel: 'Career' });
    expect(screen.getByText('Career')).toBeInTheDocument();
  });

  it('shows the value-derived emoji when emoji unset', () => {
    setup();
    expect(screen.getByText('🚀')).toBeInTheDocument();
  });

  it('shows the season emoji when set', () => {
    setup({ season: makeSeason({ emoji: '🎓' }) });
    expect(screen.getByText('🎓')).toBeInTheDocument();
  });

  it('shows motivation in italics when set', () => {
    setup({ season: makeSeason({ motivation: 'thesis is the door' }) });
    expect(screen.getByText('thesis is the door')).toBeInTheDocument();
  });

  it('shows + Add motivation when motivation unset', () => {
    setup();
    expect(screen.getByText('+ Add motivation')).toBeInTheDocument();
  });
});

describe('SeasonCard — multi-value', () => {
  it('hides +N when only one value', () => {
    setup({ season: makeSeason({ values: ['career'] }) });
    expect(screen.queryByText(/^\+\d/)).not.toBeInTheDocument();
  });

  it('shows +1 when two values', () => {
    setup({ season: makeSeason({ values: ['career', 'curiosity'] }) });
    expect(screen.getByText('+1')).toBeInTheDocument();
  });

  it('shows +2 when three values', () => {
    setup({ season: makeSeason({ values: ['career', 'curiosity', 'connect'] }) });
    expect(screen.getByText('+2')).toBeInTheDocument();
  });
});

describe('SeasonCard — deadline pill', () => {
  it('hides pill when no endDate', () => {
    setup();
    expect(screen.queryByText(/⏰/)).not.toBeInTheDocument();
  });

  it('shows deadline pill with formatted date and days remaining', () => {
    setup({ season: makeSeason({ endDate: '2026-07-12' }) });
    expect(screen.getByText('⏰ Jul 12 · 66d')).toBeInTheDocument();
  });

  it('shows OVERDUE pill for past dates', () => {
    setup({ season: makeSeason({ endDate: '2026-04-30' }) });
    expect(screen.getByText('⏰ Apr 30 · OVERDUE')).toBeInTheDocument();
  });
});

describe('SeasonCard — quests', () => {
  it('shows + Add first quest CTA when no active quests', () => {
    setup({ quests: [] });
    expect(screen.getByText('+ Add first quest')).toBeInTheDocument();
  });

  it('renders quest badge with status dot', () => {
    setup({ quests: [makeQuest({ title: 'Predict viva Qs' })] });
    expect(screen.getByText('Predict viva Qs')).toBeInTheDocument();
  });

  it('shows +N more when more than 3 quests', () => {
    setup({
      quests: [
        makeQuest({ id: 'q1', title: 'q1' }),
        makeQuest({ id: 'q2', title: 'q2' }),
        makeQuest({ id: 'q3', title: 'q3' }),
        makeQuest({ id: 'q4', title: 'q4' }),
        makeQuest({ id: 'q5', title: 'q5' }),
      ],
    });
    expect(screen.getByText('+2 more')).toBeInTheDocument();
  });

  it('hides quest count pill when 0 quests', () => {
    setup({ quests: [] });
    expect(screen.queryByText(/^⚔️/)).not.toBeInTheDocument();
  });

  it('shows quest count pill when 1+ quests', () => {
    setup({ quests: [makeQuest()] });
    expect(screen.getByText('⚔️ 1')).toBeInTheDocument();
  });

  it('hides archived quests from card', () => {
    setup({
      quests: [
        makeQuest({ id: 'q1', title: 'visible-active', status: 'active', progress: 0 }),
        makeQuest({ id: 'q2', title: 'hidden-archived', status: 'archived', progress: 0 }),
      ],
    });
    expect(screen.getByText('visible-active')).toBeInTheDocument();
    expect(screen.queryByText('hidden-archived')).not.toBeInTheDocument();
    expect(screen.getByText('⚔️ 1')).toBeInTheDocument();
  });

  it('shows completed and locked quests as badges, not just active', () => {
    setup({
      quests: [
        makeQuest({ id: 'q1', title: 'done', status: 'completed', progress: 100 }),
        makeQuest({ id: 'q2', title: 'locked one', status: 'locked', progress: 0 }),
      ],
    });
    expect(screen.getByText('done')).toBeInTheDocument();
    expect(screen.getByText('locked one')).toBeInTheDocument();
    expect(screen.getByText('⚔️ 2')).toBeInTheDocument();
  });

  it('marks the completed quest badge as completed and leaves others unmarked', () => {
    setup({
      quests: [
        makeQuest({ id: 'q1', title: 'shipped', status: 'completed', progress: 100 }),
        makeQuest({ id: 'q2', title: 'in flight', status: 'active', progress: 40 }),
      ],
    });
    expect(screen.getByTitle('shipped')).toHaveAttribute('data-completed', 'true');
    expect(screen.getByTitle('in flight')).toHaveAttribute('data-completed', 'false');
  });

  it('sorts active in-progress before locked before completed', () => {
    setup({
      quests: [
        makeQuest({ id: 'q1', title: 'q-done', status: 'completed', progress: 100 }),
        makeQuest({ id: 'q2', title: 'q-locked', status: 'locked', progress: 0 }),
        makeQuest({ id: 'q3', title: 'q-in-progress', status: 'active', progress: 50 }),
      ],
    });
    const ip = screen.getByText('q-in-progress');
    const lk = screen.getByText('q-locked');
    const dn = screen.getByText('q-done');
    expect(ip.compareDocumentPosition(lk) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lk.compareDocumentPosition(dn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('SeasonCard — rewards', () => {
  it('shows reward when set', () => {
    setup({ season: makeSeason({ reward: 'dinner with parents' }) });
    expect(screen.getByText('dinner with parents')).toBeInTheDocument();
  });

  it('shows + Add reward when unset', () => {
    setup();
    expect(screen.getByText('+ Add reward')).toBeInTheDocument();
  });

  it('shows + Add title when rewardTitle unset', () => {
    setup();
    expect(screen.getByText('+ Add title')).toBeInTheDocument();
  });

  it('shows the rewardTitle in quotes when set', () => {
    setup({ season: makeSeason({ rewardTitle: 'Doctor' }) });
    expect(screen.getByText('"Doctor"')).toBeInTheDocument();
  });
});

describe('SeasonCard — interactions', () => {
  it('opens edit modal when card body clicked', () => {
    const { onEditSeason } = setup();
    fireEvent.click(screen.getByTestId('season-card-body'));
    expect(onEditSeason).toHaveBeenCalledTimes(1);
  });

  it('opens quest (not edit) when quest badge clicked', () => {
    const { onEditSeason, onOpenQuest } = setup({
      quests: [makeQuest({ title: 'click me' })],
    });
    fireEvent.click(screen.getByText('click me'));
    expect(onOpenQuest).toHaveBeenCalledTimes(1);
    expect(onEditSeason).not.toHaveBeenCalled();
  });

  it('opens add-quest (not edit) when CTA clicked', () => {
    const { onEditSeason, onAddQuest } = setup({ quests: [] });
    fireEvent.click(screen.getByText('+ Add first quest'));
    expect(onAddQuest).toHaveBeenCalledWith('s1');
    expect(onEditSeason).not.toHaveBeenCalled();
  });

  it('opens edit only once (not twice) when motivation prompt clicked', () => {
    // stopPropagation must prevent the card-body click from firing too.
    const { onEditSeason } = setup();
    fireEvent.click(screen.getByText('+ Add motivation'));
    expect(onEditSeason).toHaveBeenCalledTimes(1);
  });

  it('opens edit only once (not twice) when reward strip clicked', () => {
    const { onEditSeason } = setup();
    fireEvent.click(screen.getByText('+ Add reward'));
    expect(onEditSeason).toHaveBeenCalledTimes(1);
  });

  it('expands hidden quests in place when +N more clicked, then collapses', () => {
    const { onEditSeason } = setup({
      quests: [
        makeQuest({ id: 'q1', title: 'q1' }),
        makeQuest({ id: 'q2', title: 'q2' }),
        makeQuest({ id: 'q3', title: 'q3' }),
        makeQuest({ id: 'q4', title: 'q4' }),
      ],
    });
    // 4th quest hidden behind the overflow badge.
    expect(screen.queryByText('q4')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('+1 more'));
    // Expands in place — does not open the edit modal.
    expect(screen.getByText('q4')).toBeInTheDocument();
    expect(onEditSeason).not.toHaveBeenCalled();
    expect(screen.queryByText('+1 more')).not.toBeInTheDocument();

    // Collapses back.
    fireEvent.click(screen.getByText('Show less'));
    expect(screen.queryByText('q4')).not.toBeInTheDocument();
    expect(screen.getByText('+1 more')).toBeInTheDocument();
  });

  it('fires onCompleteSeason when complete icon clicked, not edit', () => {
    const { onCompleteSeason, onEditSeason } = setup();
    fireEvent.click(screen.getByLabelText('Complete Season'));
    expect(onCompleteSeason).toHaveBeenCalledTimes(1);
    expect(onEditSeason).not.toHaveBeenCalled();
  });

  it('fires onDeleteSeason when delete icon clicked, not edit', () => {
    const { onDeleteSeason, onEditSeason } = setup();
    fireEvent.click(screen.getByLabelText('Delete Season'));
    expect(onDeleteSeason).toHaveBeenCalledTimes(1);
    expect(onEditSeason).not.toHaveBeenCalled();
  });

  it('opens emoji picker modal when crest clicked, not the wizard', () => {
    const { onEditSeason } = setup();
    fireEvent.click(screen.getByLabelText('Change crest emoji'));
    expect(onEditSeason).not.toHaveBeenCalled();
    // Modal renders with the same aria-label as title
    expect(screen.getAllByText('Change crest emoji').length).toBeGreaterThan(0);
  });
});

describe('SeasonCard — keyboard', () => {
  it('opens edit on Enter key', () => {
    const { onEditSeason } = setup();
    fireEvent.keyDown(screen.getByTestId('season-card-body'), { key: 'Enter' });
    expect(onEditSeason).toHaveBeenCalledTimes(1);
  });

  it('opens edit on Space key', () => {
    const { onEditSeason } = setup();
    fireEvent.keyDown(screen.getByTestId('season-card-body'), { key: ' ' });
    expect(onEditSeason).toHaveBeenCalledTimes(1);
  });

  it('ignores other keys', () => {
    const { onEditSeason } = setup();
    fireEvent.keyDown(screen.getByTestId('season-card-body'), { key: 'Tab' });
    expect(onEditSeason).not.toHaveBeenCalled();
  });
});

describe('SeasonCard — quest sort order', () => {
  it('shows in-progress quests before not-started', () => {
    setup({
      quests: [
        makeQuest({ id: 'q1', title: 'not started', progress: 0 }),
        makeQuest({ id: 'q2', title: 'in progress', progress: 50 }),
      ],
    });
    const badges = screen.getAllByRole('button').filter((b) =>
      b.textContent === 'in progress' || b.textContent === 'not started'
    );
    expect(badges[0].textContent).toBe('in progress');
    expect(badges[1].textContent).toBe('not started');
  });

  it('within in-progress group, sorts by soonest deadline first', () => {
    setup({
      quests: [
        makeQuest({ id: 'q1', title: 'later', progress: 50, deadline: '2026-12-01' }),
        makeQuest({ id: 'q2', title: 'sooner', progress: 50, deadline: '2026-06-01' }),
      ],
    });
    const sooner = screen.getByText('sooner');
    const later = screen.getByText('later');
    // DOM order check — sooner appears before later
    expect(sooner.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
