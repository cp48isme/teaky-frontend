import type { MouseEvent } from 'react';

/** Whole-row open (Clayton, 15 Dec 2026, bead e845): in a row list a click
 * anywhere on the row opens the item, the same place its one link goes. The
 * row is not itself focusable: the keyboard and screen readers keep the one
 * link per row (Enter on it opens), so there is one name per row and no
 * nested-interactive control. A click that lands on a control inside the row
 * (a link, a button, a field) is that control's, never the row's, and a click
 * that ends a text selection selects; an area marked
 * `data-row-open="ignore"` (a form inside the row) is never the row's. Pure helpers; the page wires them. */

const INTERACTIVE = 'a, button, input, select, textarea, label, summary, details, [role="button"], [role="link"], [role="checkbox"], [contenteditable="true"], [data-row-open="ignore"]';

/** True when the click should open the row's item: a plain primary click on
 * the row itself, not on a control inside it and not ending a selection. */
export function isRowOpenClick(event: Pick<MouseEvent, 'button' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'defaultPrevented' | 'target' | 'currentTarget'>, selection: string = window.getSelection?.()?.toString() ?? ''): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (selection.trim()) return false;
  const target = event.target as Element | null;
  const row = event.currentTarget as Element | null;
  if (!target || typeof target.closest !== 'function') return true;
  const control = target.closest(INTERACTIVE);
  return !control || control === row || !(row && row.contains(control));
}

/** The props a clickable row takes: the click handler and the pointer cursor. */
export function rowOpenProps(href: string | null | undefined, open: (href: string) => void): { onClick?: (event: MouseEvent<HTMLElement>) => void; style?: React.CSSProperties; 'data-row-href'?: string } {
  if (!href) return {};
  return {
    onClick: (event) => {
      if (isRowOpenClick(event)) open(href);
    },
    style: { cursor: 'pointer' },
    'data-row-href': href,
  };
}
