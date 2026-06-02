import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { Modal } from '../components/ui/Modal';
import { solarizedDark } from '../styles/theme';

function renderModal(position?: 'center' | 'right') {
  return render(
    <ThemeProvider theme={solarizedDark}>
      <Modal isOpen onClose={() => {}} position={position} title="t">
        <p>body</p>
      </Modal>
    </ThemeProvider>,
  );
}

describe('Modal position prop', () => {
  it('defaults to center layout', () => {
    renderModal();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).not.toHaveAttribute('data-position', 'right');
  });

  it('renders with data-position="right" when position="right"', () => {
    renderModal('right');
    expect(screen.getByRole('dialog')).toHaveAttribute('data-position', 'right');
  });

  it('preserves existing center modal behavior (no regression)', () => {
    renderModal('center');
    const dialog = screen.getByRole('dialog');
    expect(dialog).not.toHaveAttribute('data-position');
    // Body content still rendered.
    expect(screen.getByText('body')).toBeInTheDocument();
  });
});
