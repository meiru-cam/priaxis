/**
 * usePopoverPosition
 *
 * Shared positioning hook for portaled popovers (DatePicker,
 * DateRangePicker). Handles:
 *  - open-time placement: center on the nearest `[data-date-anchor]`
 *    ancestor of the trigger (typically a card or a modal box), falling
 *    back to the trigger itself
 *  - viewport clamping: if centering on the anchor would push the popover
 *    off-screen, try trigger-centered placement before clamping to the
 *    edge — keeps the popover visually tied to its button on narrow cards
 *  - vertical flip: open below the trigger, flip above if it would
 *    overflow the bottom
 *  - live reposition on window resize + ancestor scroll (the reason we
 *    portaled in the first place was overflow-auto ancestors, and those
 *    can still scroll while the popover is open)
 *  - close on outside pointerdown and on Escape
 */

import { useEffect, useState, type RefObject } from 'react';

interface Options {
  rootRef: RefObject<HTMLElement | null>;
  popoverRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  popW: number;
  popH: number;
}

function findTriggerButton(root: HTMLElement | null): HTMLElement | null {
  return (root?.querySelector('button') as HTMLElement | null) ?? null;
}

// App.tsx applies `zoom` on <html> for the font-size setting. Under `zoom`,
// `getBoundingClientRect()` and `window.innerWidth` report rendered pixels
// (scaled), but the `left`/`top` we set on a portaled fixed element get
// *re-scaled* by the same zoom when painted. Without compensating, the
// popover lands at `value × zoom` and overflows the viewport on edges.
function getRootZoom(): number {
  const raw = getComputedStyle(document.documentElement).zoom;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function computeCoords(trigger: HTMLElement, popW: number, popH: number) {
  const zoom = getRootZoom();
  const gap = 6;
  const margin = 8;

  // Normalize to CSS-pixel space (pre-zoom), since the popover's `left`/`top`
  // are applied in CSS pixels and then scaled by the ancestor zoom.
  const rawTrigger = trigger.getBoundingClientRect();
  const explicitAnchor = trigger.closest('[data-date-anchor]') as HTMLElement | null;
  const rawAnchor = explicitAnchor ? explicitAnchor.getBoundingClientRect() : rawTrigger;
  const triggerLeft = rawTrigger.left / zoom;
  const triggerWidth = rawTrigger.width / zoom;
  const triggerTop = rawTrigger.top / zoom;
  const triggerBottom = rawTrigger.bottom / zoom;
  const anchorLeft = rawAnchor.left / zoom;
  const anchorWidth = rawAnchor.width / zoom;
  const viewportW = window.innerWidth / zoom;
  const viewportH = window.innerHeight / zoom;

  // Prefer centering on the anchor. If that would require clamping to the
  // viewport (i.e. the anchor is narrower than the popover or positioned
  // near a screen edge), fall back to centering on the trigger so the
  // popover stays close to the button a user just clicked.
  const anchorCentered = anchorLeft + anchorWidth / 2 - popW / 2;
  const wouldClamp =
    anchorCentered < margin || anchorCentered + popW > viewportW - margin;
  let left = wouldClamp
    ? triggerLeft + triggerWidth / 2 - popW / 2
    : anchorCentered;

  if (left + popW > viewportW - margin) left = Math.max(margin, viewportW - popW - margin);
  if (left < margin) left = margin;

  let top = triggerBottom + gap;
  if (top + popH > viewportH - margin) top = Math.max(margin, triggerTop - popH - gap);

  return { top, left };
}

export function usePopoverPosition({ rootRef, popoverRef, open, onClose, popW, popH }: Options) {
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  // Position the popover whenever it opens, and keep it anchored to the
  // trigger during scroll/resize while open.
  useEffect(() => {
    if (!open) return;

    const place = () => {
      const trigger = findTriggerButton(rootRef.current);
      if (trigger) setPos(computeCoords(trigger, popW, popH));
    };
    place();

    // `capture: true` so ancestor scrolls (Eisenhower columns have
    // overflow: auto) reach us even though they don't bubble.
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, rootRef, popW, popH]);

  // Outside click + Escape.
  useEffect(() => {
    if (!open) return;

    const handlePointer = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      onClose();
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Stop the event so parent modals don't also close on the same keystroke.
      e.stopPropagation();
      onClose();
    };

    document.addEventListener('mousedown', handlePointer);
    // `capture: true` so we receive the Escape before the Modal's own
    // listener (which would otherwise close the modal with the picker).
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey, true);
    };
  }, [open, rootRef, popoverRef, onClose]);

  return pos;
}
