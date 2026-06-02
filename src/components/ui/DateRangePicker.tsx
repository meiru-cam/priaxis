/**
 * DateRangePicker
 *
 * Compact display of an [unlock — deadline] range with an edit button that
 * opens an inline two-click range picker (trip-booking style). Only handles
 * its own open/close + staging state; parent commits via `onChange` on save.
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
  isAfter,
  isBefore,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';

type DeadlineStatus = 'red' | 'yellow' | 'green' | null;

interface DateRangePickerProps {
  unlockTime?: string;
  deadline?: string;
  deadlineStatus?: DeadlineStatus;
  onChange: (range: { unlockTime?: string; deadline?: string }) => void;
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const Root = styled.div`
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
`;

const RangeText = styled.span<{ $empty: boolean }>`
  color: ${({ theme, $empty }) => $empty ? theme.colors.text.tertiary : theme.colors.text.secondary};
`;

const DeadlinePart = styled.span<{ $status?: DeadlineStatus }>`
  color: ${({ theme, $status }) => {
    switch ($status) {
      case 'red': return '#ef4444';
      case 'yellow': return '#b45309';
      case 'green': return '#059669';
      default: return theme.colors.text.secondary;
    }
  }};
  font-weight: ${({ $status }) => $status ? 500 : 400};
`;

const EditButton = styled.button`
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  background: transparent;
  color: ${({ theme }) => theme.colors.text.tertiary};
  border-radius: 4px;
  padding: 0 6px;
  height: 20px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  cursor: pointer;
  transition: all 0.15s ease;
  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
    color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

const Popover = styled.div<{ $top: number; $left: number }>`
  position: fixed;
  top: ${({ $top }) => $top}px;
  left: ${({ $left }) => $left}px;
  /* Above Modal (10000) so the picker works inside modal forms too. */
  z-index: 11000;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 8px;
  box-shadow: ${({ theme }) => theme.shadows.lg};
  padding: 6px;
  width: 222px;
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

const Day = styled.button<{ $inMonth: boolean; $isStart: boolean; $isEnd: boolean; $inRange: boolean; $isToday: boolean }>`
  border: none;
  background: transparent;
  color: ${({ theme, $inMonth }) => $inMonth ? theme.colors.text.primary : theme.colors.text.tertiary};
  height: 22px;
  padding: 0;
  border-radius: 3px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colors.bg.tertiary};
  }

  ${({ $isToday }) => $isToday && css`
    outline: 1px dashed ${({ theme }) => theme.colors.accent.purple};
  `}

  ${({ $inRange, theme }) => $inRange && css`
    background: ${theme.colors.card.purple.bg};
  `}

  ${({ $isStart, $isEnd, theme }) => ($isStart || $isEnd) && css`
    background: ${theme.colors.accent.purple};
    color: #fff;
    font-weight: 600;
    &:hover { background: ${theme.colors.accent.purple}; }
  `}
`;

const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 6px;
  gap: 6px;
`;

const Hint = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const FooterButtons = styled.div`
  display: flex;
  gap: 6px;
`;

const SmallButton = styled.button<{ $variant?: 'primary' | 'ghost' }>`
  border: 1px solid ${({ theme, $variant }) => $variant === 'primary' ? theme.colors.accent.purple : theme.colors.border.primary};
  background: ${({ theme, $variant }) => $variant === 'primary' ? theme.colors.accent.purple : 'transparent'};
  color: ${({ theme, $variant }) => $variant === 'primary' ? '#fff' : theme.colors.text.secondary};
  border-radius: 6px;
  padding: 4px 10px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  cursor: pointer;
  &:hover { opacity: 0.9; }
`;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function parseIsoDate(iso?: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = parseISO(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toIsoDate(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

function formatShort(iso?: string): string {
  const d = parseIsoDate(iso);
  return d ? format(d, 'MMM d') : '';
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function DateRangePicker({ unlockTime, deadline, deadlineStatus, onChange }: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [stagedStart, setStagedStart] = useState<Date | null>(null);
  const [stagedEnd, setStagedEnd] = useState<Date | null>(null);
  const [viewMonth, setViewMonth] = useState<Date>(() => parseIsoDate(unlockTime) || parseIsoDate(deadline) || new Date());
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const unlockDate = useMemo(() => parseIsoDate(unlockTime), [unlockTime]);
  const deadlineDate = useMemo(() => parseIsoDate(deadline), [deadline]);

  // Reset staged values + visible month only when the popover reopens, so
  // typing/selecting mid-interaction doesn't thrash the view.
  useEffect(() => {
    if (!open) return;
    setStagedStart(unlockDate);
    setStagedEnd(deadlineDate);
    setViewMonth(unlockDate || deadlineDate || new Date());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleClose = useCallback(() => setOpen(false), []);
  const popoverPos = usePopoverPosition({
    rootRef,
    popoverRef,
    open,
    onClose: handleClose,
    popW: 234,
    popH: 260,
  });

  const handleDayClick = (d: Date) => {
    if (!stagedStart || (stagedStart && stagedEnd)) {
      // Fresh selection
      setStagedStart(d);
      setStagedEnd(null);
      return;
    }
    // Second click
    if (isBefore(d, stagedStart)) {
      // If clicked before start, treat new click as new start
      setStagedStart(d);
      setStagedEnd(null);
    } else {
      setStagedEnd(d);
    }
  };

  const handleSave = () => {
    onChange({
      unlockTime: stagedStart ? toIsoDate(stagedStart) : undefined,
      deadline: stagedEnd ? toIsoDate(stagedEnd) : undefined,
    });
    setOpen(false);
  };

  const handleClear = () => {
    setStagedStart(null);
    setStagedEnd(null);
  };

  // Build 6-row grid for the visible month
  const gridDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(viewMonth), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [viewMonth]);

  const today = new Date();
  const hasAny = !!unlockTime || !!deadline;
  const unlockStr = formatShort(unlockTime);
  const deadlineStr = formatShort(deadline);

  return (
    <Root ref={rootRef}>
      <span>📅</span>
      <RangeText $empty={!hasAny}>
        {hasAny ? (
          <>
            <span>{unlockStr || '—'}</span>
            <span> — </span>
            <DeadlinePart $status={deadlineStatus}>{deadlineStr || '—'}</DeadlinePart>
          </>
        ) : (
          <span>No dates set</span>
        )}
      </RangeText>
      <EditButton type="button" onClick={() => setOpen((v) => !v)} aria-label="Edit dates">
        ✏️
      </EditButton>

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
            {gridDays.map((d) => {
              const inMonth = isSameMonth(d, viewMonth);
              const isStart = !!stagedStart && isSameDay(d, stagedStart);
              const isEnd = !!stagedEnd && isSameDay(d, stagedEnd);
              const inRange =
                !!stagedStart && !!stagedEnd &&
                isAfter(d, stagedStart) && isBefore(d, stagedEnd);
              return (
                <Day
                  key={d.toISOString()}
                  type="button"
                  $inMonth={inMonth}
                  $isStart={isStart}
                  $isEnd={isEnd}
                  $inRange={inRange}
                  $isToday={isSameDay(d, today)}
                  onClick={() => handleDayClick(d)}
                >
                  {format(d, 'd')}
                </Day>
              );
            })}
          </Grid>
          <Footer>
            <Hint>
              {!stagedStart
                ? 'Click a day for unlock'
                : !stagedEnd
                  ? 'Click a day for deadline'
                  : `${format(stagedStart, 'MMM d')} — ${format(stagedEnd, 'MMM d')}`}
            </Hint>
            <FooterButtons>
              <SmallButton type="button" onClick={handleClear}>Clear</SmallButton>
              <SmallButton type="button" $variant="primary" onClick={handleSave}>Save</SmallButton>
            </FooterButtons>
          </Footer>
        </Popover>,
        document.body
      )}
    </Root>
  );
}

export default DateRangePicker;
