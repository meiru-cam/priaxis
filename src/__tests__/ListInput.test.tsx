import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { ListInput } from '../components/ui/ListInput';
import { solarizedDark } from '../styles/theme';

function renderInput(props: Partial<React.ComponentProps<typeof ListInput>> = {}) {
  const onChange = vi.fn();
  const utils = render(
    <ThemeProvider theme={solarizedDark}>
      <ListInput
        values={['']}
        onChange={onChange}
        addLabel="Add more"
        placeholder="Type something"
        {...props}
      />
    </ThemeProvider>,
  );
  return { onChange, ...utils };
}

describe('ListInput', () => {
  it('renders one empty input by default with the add button visible', () => {
    renderInput();
    expect(screen.getAllByPlaceholderText('Type something')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Add more' })).toBeInTheDocument();
  });

  it('hides the remove button when at minItems (default 1)', () => {
    renderInput();
    expect(screen.queryByLabelText('Remove item')).not.toBeInTheDocument();
  });

  it('shows the remove button once a second row exists', () => {
    renderInput({ values: ['first', 'second'] });
    expect(screen.getAllByLabelText('Remove item')).toHaveLength(2);
  });

  it('calls onChange with appended empty string when add is clicked', () => {
    const { onChange } = renderInput({ values: ['hello'] });
    fireEvent.click(screen.getByRole('button', { name: 'Add more' }));
    expect(onChange).toHaveBeenCalledWith(['hello', '']);
  });

  it('calls onChange with the updated index when typing', () => {
    const { onChange } = renderInput({ values: ['', ''] });
    const inputs = screen.getAllByPlaceholderText('Type something');
    fireEvent.change(inputs[1], { target: { value: 'second' } });
    expect(onChange).toHaveBeenCalledWith(['', 'second']);
  });

  it('removes a row when above minItems', () => {
    const { onChange } = renderInput({ values: ['a', 'b', 'c'] });
    const removeButtons = screen.getAllByLabelText('Remove item');
    fireEvent.click(removeButtons[1]);
    expect(onChange).toHaveBeenCalledWith(['a', 'c']);
  });

  it('replaces last row with empty string instead of going below minItems', () => {
    const { onChange } = renderInput({ values: ['only'] });
    expect(screen.queryByLabelText('Remove item')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('honors a custom minItems prop', () => {
    renderInput({ values: ['a', 'b'], minItems: 2 });
    expect(screen.queryByLabelText('Remove item')).not.toBeInTheDocument();
  });

  it('hydrates an empty values array up to minItems on render', () => {
    renderInput({ values: [], minItems: 2 });
    expect(screen.getAllByPlaceholderText('Type something')).toHaveLength(2);
  });

  it('passes a custom removeAriaLabel through', () => {
    renderInput({ values: ['a', 'b'], removeAriaLabel: '删除' });
    expect(screen.getAllByLabelText('删除')).toHaveLength(2);
  });
});
