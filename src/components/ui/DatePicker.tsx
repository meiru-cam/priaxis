/**
 * DatePicker — compact single-date popover picker.
 *
 * Drop-in replacement for `<input type="date">`. We use this instead of the
 * native input so the calendar popover participates in the zoomed layout
 * when font-size=large (CSS `zoom` misplaces Chrome's native picker).
 */

import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import styled, { css } from 'styled-components';
import { usePopoverPosition } from './usePopoverPosition';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';

interface DatePickerProps {
  value?: string;
  onChange: (iso: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  className?: string;
}

const Root = styled.div`
  position: relative;
  display: inline-block;
`;

const Trigger = styled.button<{ $size: 'sm' | 'md'; $empty: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: ${({ $size }) => ($size === 'sm' ? '2px 8px' : '8px 10px')};
  height: ${({ $size }) => ($size === 'sm' ? '26px' : '38px')};
  border: 1px solid ${({ theme }) => theme.colors.input.border};
  border-radius: ${({ $size }) => ($size === 'sm' ? '6px' : '8px')};
  background: ${({ theme }) => theme.colors.input.bg};
  color: ${({ theme, $empty }) => ($empty ? theme.colors.text.tertiary : theme.colors.input.text)};
  font-size: ${({ $size, theme }) => ($size === 'sm' ? theme.typography.sizes.xs : theme.typography.sizes.sm)};
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;

  &:hover { border-color: ${({ theme }) => theme.colors.accent.purple}; }
  &:focus { outline: none; border-color: ${({ theme }) => theme.colors.accent.purple}; }
`;

const Popover = styled.div<{ $top: number; $left: number }>`
  position: fixed;
  top: ${({ $top }) => $top}px;
  left: ${({ $left }) => $left}px;
  /* Above Modal (10000) so the picker is usable inside forms rendered in modals. */
  z-index: 11000;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 8px;
  box-shadow: ${({ theme }) => theme.shadows.lg};
  padding: 6px;
  width: 210px;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
`;

const MonthLabel = styled.div`
  font-weight: 600;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.primary};
`;

const NavBtn = styled.button`
  border: none;
  background: transparent;
  color: ${({ theme }) => theme.colors.text.secondary};
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  padding: 0 4px;
  line-height: 1;
  border-radius: 4px;
  &:hover { background: ${({ theme }) => theme.colors.bg.tertiary}; }
`;

const WeekHeader = styled.div`
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 1px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  text-align: center;
  margin-bottom: 2px;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 1px;
`;

const Day = styled.button<{ $inMonth: boolean; $isSelected: boolean; $isToday: boolean }>`
  border: none;
  background: transparent;
  color: ${({ theme, $inMonth }) => ($inMonth ? theme.colors.text.primary : theme.colors.text.tertiary)};
  height: 22px;
  padding: 0;
  border-radius: 3px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  cursor: pointer;

  &:hover { background: ${({ theme }) => theme.colors.bg.tertiary}; }

  ${({ $isToday, theme }) => $isToday && css`
    outline: 1px dashed ${theme.colors.accent.purple};
  `}

  ${({ $isSelected, theme }) => $isSelected && css`
    background: ${theme.colors.accent.purple};
    color: #fff;
    font-weight: 600;
    &:hover { background: ${theme.colors.accent.purple}; }
  `}
`;

const Footer = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 4px;
  margin-top: 6px;
`;

const SmallButton = styled.button<{ $variant?: 'ghost' }>`
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  background: transparent;
  color: ${({ theme }) => theme.colors.text.secondary};
  border-radius: 4px;
  padding: 2px 8px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  cursor: pointer;
  &:hover { opacity: 0.9; }
`;

function parseIsoDate(iso?: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = parseISO(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toIsoDate(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

export function DatePicker({
  value,
  onChange,
  placeholder = 'Pick date',
  ariaLabel,
  size = 'md',
  className,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => parseIsoDate(value), [value]);
  const [viewMonth, setViewMonth] = useState<Date>(() => selected || new Date());
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Reset the visible month only when the popover (re)opens — not on every
  // `selected` change, which would yank the month view mid-interaction.
  useEffect(() => {
    if (open) setViewMonth(selected || new Date());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleClose = useCallback(() => setOpen(false), []);
  const popoverPos = usePopoverPosition({
    rootRef,
    popoverRef,
    open,
    onClose: handleClose,
    popW: 222,
    popH: 240,
  });

  const gridDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(viewMonth), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [viewMonth]);

  const today = new Date();
  const display = selected ? format(selected, 'MMM d, yyyy') : placeholder;

  return (
    <Root ref={rootRef} className={className}>
      <Trigger
        type="button"
        $size={size}
        $empty={!selected}
        onClick={() => setOpen((v) => !v)}
        aria-label={ariaLabel || 'Pick date'}
      >
        📅 <span>{display}</span>
      </Trigger>

      {open && createPortal(
        <Popover ref={popoverRef} $top={popoverPos.top} $left={popoverPos.left}>
          <Header>
            <NavBtn type="button" onClick={() => setViewMonth((m) => subMonths(m, 1))} aria-label="Previous month">‹</NavBtn>
            <MonthLabel>{format(viewMonth, 'MMMM yyyy')}</MonthLabel>
            <NavBtn type="button" onClick={() => setViewMonth((m) => addMonths(m, 1))} aria-label="Next month">›</NavBtn>
          </Header>
          <WeekHeader>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <div key={w}>{w}</div>)}
          </WeekHeader>
          <Grid>
            {gridDays.map((d) => (
              <Day
                key={d.toISOString()}
                type="button"
                $inMonth={isSameMonth(d, viewMonth)}
                $isSelected={!!selected && isSameDay(d, selected)}
                $isToday={isSameDay(d, today)}
                onClick={() => {
                  onChange(toIsoDate(d));
                  setOpen(false);
                }}
              >
                {format(d, 'd')}
              </Day>
            ))}
          </Grid>
          {selected && (
            <Footer>
              <SmallButton type="button" onClick={() => { onChange(''); setOpen(false); }}>Clear</SmallButton>
            </Footer>
          )}
        </Popover>,
        document.body
      )}
    </Root>
  );
}

export default DatePicker;
