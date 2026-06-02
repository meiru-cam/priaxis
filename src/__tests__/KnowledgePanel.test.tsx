import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { themes } from '../styles/theme';
import { KnowledgePanel } from '../features/forecast/KnowledgePanel';
import { useKGStore } from '../stores';

const theme = themes.dark.solarized;
const wrap = (ui: React.ReactNode) =>
  render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

// Reset KG store between tests.
const resetKG = () => {
  useKGStore.setState({
    nodes: [],
    edges: [],
    lastSynthesis: null,
    synthesisCadence: 'weekly',
  });
};

describe('KnowledgePanel', () => {
  beforeEach(() => {
    resetKG();
    vi.restoreAllMocks();
    global.fetch = vi.fn();
  });

  it('renders the three right-rail sections expanded by default', () => {
    wrap(<KnowledgePanel />);
    expect(screen.getByRole('button', { name: /Values 0/i })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Goals 0/i })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Patterns 0/i })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/No confirmed values yet/i)).toBeInTheDocument();
    expect(screen.getByText(/No confirmed goals yet/i)).toBeInTheDocument();
    expect(screen.getByText(/No confirmed patterns yet/i)).toBeInTheDocument();
  });

  it('collapses and expands a section when its toggle is clicked', () => {
    wrap(<KnowledgePanel />);
    const toggle = screen.getByRole('button', { name: /Patterns 0/i });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/No confirmed patterns yet/i)).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/No confirmed patterns yet/i)).toBeInTheDocument();
  });

  it('shows proposed nodes in the matching section on first mount', () => {
    useKGStore.setState({
      nodes: [
        {
          id: 'p1', type: 'pattern', label: 'P1', description: '',
          confidence: 0.5, status: 'proposed', source: 'inferred',
          linkedEntities: [], tags: [],
          createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
        },
      ],
      edges: [],
      lastSynthesis: null,
      synthesisCadence: 'weekly',
    });
    wrap(<KnowledgePanel />);
    expect(screen.getByRole('button', { name: /Patterns 0/i })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('heading', { name: 'P1' })).toBeInTheDocument();
  });

  it('renders multiple proposed nodes in the matching review section', () => {
    useKGStore.setState({
      nodes: [
        {
          id: 'p1', type: 'pattern', label: 'P1', description: '',
          confidence: 0.5, status: 'proposed', source: 'inferred',
          linkedEntities: [], tags: [],
          createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
        },
        {
          id: 'p2', type: 'pattern', label: 'P2', description: '',
          confidence: 0.5, status: 'proposed', source: 'inferred',
          linkedEntities: [], tags: [],
          createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
        },
      ],
      edges: [],
      lastSynthesis: null,
      synthesisCadence: 'weekly',
    });
    wrap(<KnowledgePanel />);
    expect(screen.getByRole('button', { name: /Patterns 0/i })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('heading', { name: 'P1' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'P2' })).toBeInTheDocument();
  });

  it('synthesize button click does not toggle a section', () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ proposed: [], degraded: false }),
    });
    wrap(<KnowledgePanel />);
    const toggle = screen.getByRole('button', { name: /Patterns 0/i });
    const synth = screen.getByRole('button', { name: /Synthesize/i });
    fireEvent.click(synth);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });

  it('calls bulkAddNodes + setLastSynthesis on successful synthesis', async () => {
    const proposed = [{
      id: 'new-1', type: 'pattern', label: 'New pattern', description: '',
      confidence: 0.8, status: 'proposed', source: 'inferred',
      linkedEntities: [], tags: [],
      createdAt: '2026-05-28T00:00:00Z', updatedAt: '2026-05-28T00:00:00Z',
    }];
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({ proposed, degraded: false }),
    });
    const bulkAddSpy = vi.spyOn(useKGStore.getState(), 'bulkAddNodes');
    const setLastSpy = vi.spyOn(useKGStore.getState(), 'setLastSynthesis');
    wrap(<KnowledgePanel />);
    fireEvent.click(screen.getByRole('button', { name: /Synthesize/i }));
    await waitFor(() => {
      expect(bulkAddSpy).toHaveBeenCalledWith(proposed);
      expect(setLastSpy).toHaveBeenCalled();
    });
  });

  it('shows a notice when synthesis fails (HTTP error)', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({}),
    });
    wrap(<KnowledgePanel />);
    fireEvent.click(screen.getByRole('button', { name: /Synthesize/i }));
    await screen.findByText(/Synthesis unavailable/i);
  });
});
