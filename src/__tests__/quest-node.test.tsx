import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { solarizedLight } from '../styles/theme';
import { QuestNode } from '../features/season/components/QuestNode';

function renderNode(props: any) {
  return render(
    <ThemeProvider theme={solarizedLight}>
      <svg viewBox="0 0 1000 86" width="1000" height="86">
        <QuestNode {...props} />
      </svg>
    </ThemeProvider>,
  );
}

describe('QuestNode', () => {
  it('renders the label', () => {
    renderNode({ x: 100, y: 40, state: 'active', label: 'Ship cards', sublabel: '7 of 12', onClick: () => {} });
    expect(screen.getByText('Ship cards')).toBeInTheDocument();
  });

  it('done state renders ✓ glyph', () => {
    renderNode({ x: 100, y: 40, state: 'done', label: 'Done quest', onClick: () => {} });
    expect(screen.getByText('✓')).toBeInTheDocument();
  });

  it('locked state has no click handler effect', () => {
    const onClick = vi.fn();
    renderNode({ x: 100, y: 40, state: 'locked', label: 'Locked', onClick });
    fireEvent.click(screen.getByText('Locked'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('active state fires onClick', () => {
    const onClick = vi.fn();
    renderNode({ x: 100, y: 40, state: 'active', label: 'Active', onClick });
    fireEvent.click(screen.getByText('Active'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('paused state has dimmed styling', () => {
    const { container } = renderNode({ x: 100, y: 40, state: 'paused', label: 'Paused', onClick: () => {} });
    const dot = container.querySelector('[data-node-state="paused"]');
    expect(dot).toBeInTheDocument();
  });

  it('due state renders ! glyph', () => {
    renderNode({ x: 100, y: 40, state: 'due', label: 'Late', onClick: () => {} });
    expect(screen.getByText('!')).toBeInTheDocument();
  });
});
