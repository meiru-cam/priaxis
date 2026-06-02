import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { solarizedLight } from '../styles/theme';
import { SeasonStoryMap } from '../features/season/components/SeasonStoryMap';

const mkSeason = (id: string, name: string, values: string[] = ['career']) => ({
  id, name, values, status: 'active', startDate: '2026-01-01', endDate: '2026-12-31',
});

describe('SeasonStoryMap', () => {
  it('renders one lane per season', () => {
    render(
      <ThemeProvider theme={solarizedLight}>
        <SeasonStoryMap
          seasons={[mkSeason('s1', 'Alpha'), mkSeason('s2', 'Beta')] as any}
          questsBySeason={{}}
          linkedTasksByQuest={{}}
        />
      </ThemeProvider>,
    );
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
  });

  it('shows empty state when no seasons', () => {
    render(
      <ThemeProvider theme={solarizedLight}>
        <SeasonStoryMap seasons={[]} questsBySeason={{}} linkedTasksByQuest={{}} />
      </ThemeProvider>,
    );
    expect(screen.getByText(/no seasons/i)).toBeInTheDocument();
  });
});
