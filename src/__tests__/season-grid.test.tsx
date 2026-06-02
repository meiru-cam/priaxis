import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { SeasonGrid } from '../features/season/components/SeasonGrid';
import { solarizedDark } from '../styles/theme';
import type { Season, MainQuest, Category } from '../types/task';

function makeSeason(id: string, name: string, values: string[] = ['career']): Season {
  return {
    id, name, category: values[0], values,
    startDate: '2026-01-01', status: 'active',
    createdAt: '2026-01-01T00:00:00Z',
  };
}

function makeQuest(id: string, seasonId: string): MainQuest {
  return {
    id, title: id, seasonId, status: 'active', progress: 0,
    important: false, progressType: 'percentage',
    createdAt: '2026-01-01T00:00:00Z',
  };
}

const categories: Category[] = [
  { id: 'career', name: '🚀 Career', nameEn: 'Career', icon: '🚀', color: '' },
  { id: 'curiosity', name: '🔭 Curiosity', nameEn: 'Curiosity', icon: '🔭', color: '' },
];

function setup(props: Partial<React.ComponentProps<typeof SeasonGrid>> = {}) {
  const callbacks = {
    onOpenQuest: vi.fn(),
    onAddQuest: vi.fn(),
    onEditSeason: vi.fn(),
    onCompleteSeason: vi.fn(),
    onDeleteSeason: vi.fn(),
    onChangeEmoji: vi.fn(),
  };
  render(
    <ThemeProvider theme={solarizedDark}>
      <SeasonGrid
        seasons={[]}
        quests={[]}
        categories={categories}
        {...callbacks}
        {...props}
      />
    </ThemeProvider>,
  );
  return callbacks;
}

describe('SeasonGrid', () => {
  it('shows empty state when no seasons', () => {
    setup();
    expect(screen.getByText(/No seasons yet/i)).toBeInTheDocument();
  });

  it('renders one card per season', () => {
    setup({
      seasons: [makeSeason('s1', 'Alpha'), makeSeason('s2', 'Beta')],
    });
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
  });

  it('passes only this-season quests to each card', () => {
    setup({
      seasons: [makeSeason('s1', 'Alpha')],
      quests: [makeQuest('q1', 's1'), makeQuest('q2', 'OTHER')],
    });
    expect(screen.getByText('⚔️ 1')).toBeInTheDocument();
  });

  it('forwards quest badge clicks to onOpenQuest', () => {
    const { onOpenQuest } = setup({
      seasons: [makeSeason('s1', 'Alpha')],
      quests: [makeQuest('qX', 's1')],
    });
    fireEvent.click(screen.getByText('qX'));
    expect(onOpenQuest).toHaveBeenCalledTimes(1);
  });
});
