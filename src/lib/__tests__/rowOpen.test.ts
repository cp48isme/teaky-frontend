import { describe, expect, it } from 'vitest';
import { isRowOpenClick } from '../rowOpen';

/** Bead e845 (Clayton, 15 Dec 2026): a click anywhere on a row opens its
 * item; a click on a control inside the row is the control's. */

function rowWith(inner: string): { row: HTMLElement; find: (selector: string) => HTMLElement } {
  const row = document.createElement('div');
  row.innerHTML = inner;
  document.body.appendChild(row);
  return { row, find: (selector) => row.querySelector(selector) as HTMLElement };
}

const click = (target: Element, row: Element, extra: Partial<{ button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean }> = {}) => ({
  button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false, target, currentTarget: row, ...extra,
});

describe('isRowOpenClick', () => {
  it('opens on a plain click on the row or its text', () => {
    const { row, find } = rowWith('<span class="text">W700001</span>');
    expect(isRowOpenClick(click(row, row), '')).toBe(true);
    expect(isRowOpenClick(click(find('.text'), row), '')).toBe(true);
  });

  it('leaves a click on a link, a button, a field or an ignored area to it', () => {
    const { row, find } = rowWith('<a href="/x"><span class="in-link">x</span></a><button>Fetch now</button><input /><div data-row-open="ignore"><p class="form-text">Add art</p></div>');
    expect(isRowOpenClick(click(find('.in-link'), row), '')).toBe(false);
    expect(isRowOpenClick(click(find('button'), row), '')).toBe(false);
    expect(isRowOpenClick(click(find('input'), row), '')).toBe(false);
    expect(isRowOpenClick(click(find('.form-text'), row), '')).toBe(false);
  });

  it('does not open on a modified or secondary click, a handled click, or the end of a text selection', () => {
    const { row } = rowWith('<span>x</span>');
    expect(isRowOpenClick(click(row, row, { metaKey: true }), '')).toBe(false);
    expect(isRowOpenClick(click(row, row, { ctrlKey: true }), '')).toBe(false);
    expect(isRowOpenClick(click(row, row, { button: 1 }), '')).toBe(false);
    expect(isRowOpenClick(click(row, row, { defaultPrevented: true }), '')).toBe(false);
    expect(isRowOpenClick(click(row, row), 'W7000')).toBe(false);
  });
});
