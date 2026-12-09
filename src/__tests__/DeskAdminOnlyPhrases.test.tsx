import { describe, expect, it } from 'vitest';
import { STAFF_ROLE_GETS } from '../lib/roles';
import { KIND_LABEL } from '../lib/proposalsCopy';

/** Clayton's words (8 Dec 2026, 14:30 and 21:36), Fable's design: what the
 * Desk line says "stay with the shop's admin", and the one thing it says the
 * desk can do instead. The backend pins the same phrases in
 * tests/unit/server/test_desk_line_admin_only.py and maps each to its routes
 * in the committed access matrix (the admin-only ones refused to Desk and
 * allowed to printer_admin; the void allowed to both); this test holds the
 * screen's line to exactly those phrases. */
const DESK_ADMIN_ONLY_PHRASES = ['settling tax', 'reopening a batch', 'cancelling an order', 'the team', 'MIS settings', 'settings', 'DocketManager numbers', 'QuickBooks'];

// The void's word is the one on Desk's void control (KIND_LABEL.void_order,
// "Void this order"), read here so the line and the control cannot drift.
const VOID_WORD = KIND_LABEL.void_order.split(' ')[0]!;
const DESK_CAN_INSTEAD = `the desk can propose to ${VOID_WORD} one instead; a second person approves`;

/** "A, B, C and D" -> [A, B, C, D]. */
function listItems(list: string): string[] {
  return list.split(/, | and /).map((item) => item.trim());
}

describe("the Desk line's admin-only list", () => {
  it('names exactly the pinned phrases, and the printer admin line names the same ones', () => {
    const desk = STAFF_ROLE_GETS.order_desk!;
    const deskList = desk.match(/\. ([^.]*) stay with the shop's admin\.$/)?.[1];
    expect(deskList).toBeDefined();
    const [first, ...rest] = listItems(deskList!);
    // The sentence starts with the first phrase, so only its capital differs.
    const deskItems = [first!.charAt(0).toLowerCase() + first!.slice(1), ...rest];
    expect(deskItems.map((item) => item.replace(/ \([^)]*\)$/, ''))).toEqual(DESK_ADMIN_ONLY_PHRASES);
    // The only aside is the void, on "cancelling an order", in the control's word.
    expect(deskItems.filter((item) => item.includes('('))).toEqual([`cancelling an order (${DESK_CAN_INSTEAD})`]);

    const admin = STAFF_ROLE_GETS.printer_admin!;
    const adminList = admin.match(/^Runs the shop: everything the desk does, plus ([^.]*)\.$/)?.[1];
    expect(adminList).toBeDefined();
    expect([...listItems(adminList!)].sort()).toEqual([...DESK_ADMIN_ONLY_PHRASES].sort());
  });
});
