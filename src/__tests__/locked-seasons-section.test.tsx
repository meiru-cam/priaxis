import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { LockedSeasonsSection } from '../features/season/components/LockedSeasonsSection';
import { solarizedDark } from '../styles/theme';
import type { Season } from '../types/task';

function makeSeason(overrides: Partial<Season> = {}): Season {
  return {
    id: 's1',
    name: 'Test Season',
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

function setup(props: Partial<React.ComponentProps<typeof LockedSeasonsSection>> = {}) {
  const onEditSeason = vi.fn();
  render(
    <ThemeProvider theme={solarizedDark}>
      <LockedSeasonsSection
        seasons={props.seasons ?? []}
        onEditSeason={onEditSeason}
      />
    </ThemeProvider>,
  );
  return { onEditSeason };
}

describe('LockedSeasonsSection', () => {
  it('renders nothing when the list is empty', () => {
    const { container } = render(
      <ThemeProvider theme={solarizedDark}>
        <LockedSeasonsSection seasons={[]} onEditSeason={() => {}} />
      </ThemeProvider>,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders one row per locked season inside a collapsed <details>', () => {
    setup({
      seasons: [
        makeSeason({ id: 's1', name: 'Summer Reset', startDate: '2099-06-01' }),
        makeSeason({ id: 's2', name: 'Autumn Build', startDate: '2099-09-15' }),
      ],
    });
    expect(screen.getByText(/🔒\s*Locked\s*\(2\)/)).toBeInTheDocument();
    expect(screen.getByText('Summer Reset')).toBeInTheDocument();
    expect(screen.getByText(/Jun 1/)).toBeInTheDocument();
    expect(screen.getByText('Autumn Build')).toBeInTheDocument();
    expect(screen.getByText(/Sep 15/)).toBeInTheDocument();
  });

  it('invokes onEditSeason when a row is clicked', () => {
    const season = makeSeason({ id: 's1', name: 'Summer Reset' });
    const { onEditSeason } = setup({ seasons: [season] });
    fireEvent.click(screen.getByText('Summer Reset'));
    expect(onEditSeason).toHaveBeenCalledWith(season);
  });

  it('renders the emoji when set', () => {
    setup({ seasons: [makeSeason({ emoji: '🌞', name: 'Sunny' })] });
    expect(screen.getByText(/🌞/)).toBeInTheDocument();
  });
});
