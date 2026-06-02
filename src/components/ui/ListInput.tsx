import styled from 'styled-components';
import { Input } from './Input';
import { Button } from './Button';

export interface ListInputProps {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  addLabel: string;
  /**
   * Minimum number of items the list collapses to. When the user removes the
   * last visible row, the value is replaced with `minItems` empty strings
   * rather than going to length 0. Default 1.
   */
  minItems?: number;
  removeAriaLabel?: string;
}

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Row = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
`;

const RemoveButton = styled.button`
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  background: ${({ theme }) => theme.colors.bg.tertiary};
  color: ${({ theme }) => theme.colors.text.secondary};
  border-radius: 8px;
  padding: 6px 10px;
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  line-height: 1;
  opacity: 0.85;
  transition: opacity 0.2s;

  &:hover {
    opacity: 1;
  }
`;

export function ListInput({
  values,
  onChange,
  placeholder,
  addLabel,
  minItems = 1,
  removeAriaLabel = 'Remove item',
}: ListInputProps) {
  const items = values.length === 0 && minItems > 0
    ? Array.from({ length: minItems }, () => '')
    : values;

  const update = (index: number, value: string) => {
    const next = [...items];
    next[index] = value;
    onChange(next);
  };

  const add = () => {
    onChange([...items, '']);
  };

  const remove = (index: number) => {
    if (items.length <= minItems) {
      const next = [...items];
      next[index] = '';
      onChange(next);
      return;
    }
    onChange(items.filter((_, i) => i !== index));
  };

  return (
    <Wrapper>
      {items.map((item, index) => (
        <Row key={index}>
          <Input
            value={item}
            onChange={(e) => update(index, e.target.value)}
            placeholder={placeholder}
          />
          {items.length > minItems && (
            <RemoveButton
              type="button"
              aria-label={removeAriaLabel}
              onClick={() => remove(index)}
            >
              ✕
            </RemoveButton>
          )}
        </Row>
      ))}
      <Button type="button" variant="ghost" size="sm" onClick={add}>
        {addLabel}
      </Button>
    </Wrapper>
  );
}
