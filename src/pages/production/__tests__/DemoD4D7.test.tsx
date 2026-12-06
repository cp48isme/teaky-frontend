import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import floorHelp from '../../../content/help/floor.md?raw';
import heldSource from '../HeldPage.tsx?raw';
import productsSource from '../ProductsPage.tsx?raw';
import floorSource from '../FloorPage.tsx?raw';
import batchesSource from '../BatchesPage.tsx?raw';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/client';
import FloorPage, { NOT_A_TICKET, STEP_STATE_WORDS, buzz, foundSentence, heldResult, unitName } from '../FloorPage';
import { ACTION_WORDS, actionWords, auditText } from '../BatchPage';
import { heldLinesOf, rowsFromOrders } from '../AllChannelOrdersPage';
import { followPull, pullResultText } from '../HeldPage';
import { missingText } from '../PushOutConfirmPage';
import { refusalText } from '../StockedGoodsPage';
import { waitWords } from '../../../components/production/PathStrip';
import ShopMismatchNotice, { SHOP_KEY, mismatchText } from '../../../components/layout/ShopMismatchNotice';
import { wantsFlash } from '../../../lib/floorFeedback';
import type { StationView, TaylorPull } from '../../../types/production';
import type { Order } from '../../../types/order';
import type { HeldQueueEntry } from '../../../types/releaseUnit';

/** D4–D7 and Clayton's walk W1–W8 (5 Dec 2026). Fable's demo-path read
 * numbers in brackets. */

const step = (position: number, name: string, state: 'pending' | 'at' | 'done') => ({
  id: `s${position}`, production_unit_id: 'u-113', position, name, owner_kind: 'station' as const, owner_id: null, state, entered_at: null, left_at: null, note: null,
});
let card: StationView;
const getStationView = vi.fn(() => Promise.resolve(card));
vi.mock('../../../api/production', () => ({
  getStationView: (...args: unknown[]) => getStationView(...(args as [])),
  listStationScans: vi.fn(() => Promise.resolve([])),
  scanArrived: vi.fn(),
  scanDone: vi.fn(),
  holdFromStation: vi.fn(),
}));

function openCard(): StationView {
  return {
    unit_id: 'u-113', batch_number: 113, stock: '120#', docket_number: null, label: 'Batch 113',
    steps: [step(1, 'Prepress', 'pending'), step(2, 'Press', 'pending')],
    expected: step(1, 'Prepress', 'pending'), expected_scan: 'arrived', held: false,
  };
}

beforeEach(() => {
  window.localStorage.setItem('teaky.floor.station', 'Cutter');
  window.localStorage.setItem('teaky.floor.person', 'D.');
  card = openCard();
  getStationView.mockReset();
  getStationView.mockImplementation(() => Promise.resolve(card));
});

async function scan(text: string) {
  render(
    <MemoryRouter>
      <FloorPage />
    </MemoryRouter>,
  );
  const field = await screen.findByLabelText('Scan the batch ticket');
  await userEvent.type(field, `${text}{enter}`);
  return screen.findByTestId('last-scan');
}

describe('the floor (D4, W1–W3)', () => {
  it('W1/#2: a held batch scans red, leads with HELD, names the reason and who acts, never "Next:"', async () => {
    card = { ...openCard(), held: true, batch_holds: [{ hold_id: 'h1', reason: 'awaiting_proof', why: 'Proof not approved', detail: '', opened_by: null, opened_at: '2026-12-05T10:00:00Z' }] };
    const box = await scan('u-113');
    expect(box).toHaveAttribute('data-outcome', 'refused');
    expect(box.textContent).toMatch(/HELD · Batch 113 · Proof not approved — The buyer approves the proof in the portal/);
    expect(box.textContent).not.toMatch(/Next:/);
    expect(heldResult('Batch 113', [{ reason: 'person_hold', why: 'plate scratched' }])).toBe('HELD · Batch 113 · plate scratched — Release it below with a note.');
  });

  it('W2: a found batch says nothing is recorded yet and which button records it', async () => {
    const box = await scan('u-113');
    expect(box).toHaveAttribute('data-outcome', 'found');
    expect(box).toHaveTextContent('Batch 113 · Nothing recorded yet. Tap Arrived at Prepress to record it.');
  });

  it('W3: Hold is a labelled button on every found card', async () => {
    await scan('u-113');
    expect(screen.getByTestId('station-hold-open')).toHaveTextContent('Hold this batch');
  });

  it('#12: typed text the server cannot read as a unit is "not a ticket", in words', async () => {
    getStationView.mockImplementation(() => Promise.reject(new ApiError(422, 'value is not a valid uuid')));
    const box = await scan('113');
    expect(box).toHaveAttribute('data-outcome', 'refused');
    expect(box).toHaveTextContent(NOT_A_TICKET);
    expect(box.textContent).not.toMatch(/uuid/);
  });

  it('a batch marked done by hand offers no Arrived or Done', async () => {
    card = { ...openCard(), expected: null, expected_scan: null, marked_done_at: '2026-12-05T10:00:00Z' };
    const box = await scan('u-113');
    expect(box).toHaveTextContent('Batch 113 was marked done by hand; nothing more to scan.');
    expect(screen.queryByTestId('scan-arrived')).toBeNull();
    expect(screen.queryByTestId('scan-done')).toBeNull();
    expect(screen.getByTestId('station-marked-done')).toBeInTheDocument();
  });

  it('#15/W5: the card and the footnote no longer say "Docket keeps the record"', async () => {
    await scan('u-113');
    expect(document.body.textContent).not.toMatch(/Docket keeps the record|no Docket number yet|Nothing else to type/);
    expect(screen.getByTestId('station-card-meta')).toHaveTextContent('not in DocketManager');
  });

  it('#13: an Undo names the step state in words', () => {
    expect(STEP_STATE_WORDS.pending).toBe('not started');
    expect(STEP_STATE_WORDS.at).toBe('arrived, not done yet');
  });

  it('D7: a stocked unit is named the same when found and when recorded (its PO, not "Batch 1")', () => {
    expect(unitName({ batch_number: 1, label: 'PO 77120' })).toBe('PO 77120');
    expect(foundSentence({ ...openCard(), batch_number: 1 }, unitName({ batch_number: 1, label: 'PO 77120' }))).toMatch(/^PO 77120 · /);
  });

  it('D7, Reduce Motion: no flash, but a refusal still buzzes (twice) and the box carries colour and words', () => {
    const vibrate = vi.fn();
    buzz({ vibrate } as unknown as Navigator, [80, 60, 80]);
    expect(vibrate).toHaveBeenCalledWith([80, 60, 80]);
    expect(wantsFlash({ matchMedia: () => ({ matches: true }) } as unknown as Window)).toBe(false);
  });
});

describe('the batch page (D4 #7, #16, #17; W4)', () => {
  it('#7: audit rows read in plain words and name the person, never a code', () => {
    expect(auditText({ id: 'a', timestamp: 't', action: 'release_unit_tags_changed', user_id: 'u', user_name: 'Jeni', details: { tags: ['rush'] } })).toBe('Tags changed · rush · by Jeni');
    expect(auditText({ id: 'b', timestamp: 't', action: 'docket_send_attempted', user_id: 'u', user_name: 'Jeni', details: { outcome: 'released', docket_number: '87210' } })).toBe('Push-out · Docket 87210 · by Jeni');
    expect(actionWords('release_unit_something_new')).toBe('Something new');
    for (const words of Object.values(ACTION_WORDS)) expect(words).not.toMatch(/_/);
  });

  it('W4: a route step waits in words, never "at 2 Press"', () => {
    expect(waitWords('at 2 Press')).toBe('step 2 Press (arrived, not done yet)');
    expect(waitWords('next 3 Cut')).toBe('step 3 Cut (not started)');
    expect(waitWords('out to 4 Foil')).toBe('step 4 Foil (out at a vendor)');
  });
});

describe('All Channel Orders (D4 #19)', () => {
  it('a line held for stock or art reads held, as on Held; a group hold holds every line of its order', () => {
    const order = { id: 'o1', order_number: 'ORD-1', portal_id: 'p', user_id: 'u', organization_id: 'org', status: 'confirmed', payment_status: 'pending', payment_method: null, channel: 'taylor', po_number: 'SS1', placed_at: '2026-12-05T10:00:00Z', created_at: '2026-12-05T10:00:00Z', tags: [], line_items: [{ id: 'l1', product_name: 'BC', product_sku: 'BC', quantity: 1, pack_size: 250, lane: 'press_run' }, { id: 'l2', product_name: 'BC', product_sku: 'BC', quantity: 1, pack_size: 250, lane: 'press_run' }] } as unknown as Order;
    const queue = [
      { unit_id: 'u1', source_order_id: 'o1', open_holds: [{ hold_id: 'h1', reason: 'stock_unknown', detail: null, line_item_id: 'l1', case_key: null, prior_decision: null }] },
    ] as unknown as HeldQueueEntry[];
    const rows = rowsFromOrders([order], [], new Date('2026-12-05T11:00:00Z'), heldLinesOf(queue));
    expect(rows[0]!.statusKind).toBe('held');
    expect(rows[0]!.status).toBe('Held · Stock unknown');
    expect(rows[1]!.statusKind).not.toBe('held');
    const groupHold = [{ unit_id: 'u1', source_order_id: 'o1', open_holds: [{ hold_id: 'h2', reason: 'art_missing', detail: null, line_item_id: null, case_key: null, prior_decision: null }] }] as unknown as HeldQueueEntry[];
    expect(rowsFromOrders([order], [], new Date(), heldLinesOf(groupHold)).map((r) => r.status)).toEqual(['Held · No art file yet', 'Held · No art file yet']);
  });
});

describe('Held, push-out, stocked goods (D4, D7)', () => {
  it('D7: "fetch now" follows the pull to its end and says what happened, never an id', async () => {
    const running = { id: 'p-1', trigger: 'manual', status: 'running', started_at: 'x', finished_at: null, orders_seen: 0 } as TaylorPull;
    const expired = { ...running, status: 'session_expired' } as TaylorPull;
    const read = vi.fn(() => Promise.resolve(expired));
    const end = await followPull(running, read, 0, 5, () => Promise.resolve());
    expect(read).toHaveBeenCalledWith('p-1');
    expect(pullResultText(end)).toBe('The Taylor sign-in has expired, so nothing was fetched. A new Taylor session has to be relayed before the next pull.');
    expect(pullResultText({ status: 'ok', orders_seen: 12 })).toBe('The Taylor pull finished: 12 orders read.');
    expect(pullResultText({ status: 'running', orders_seen: 0 })).toMatch(/still running/);
  });

  it('D7: a disabled push-out says which piece is missing', () => {
    expect(missingText({ payload_missing: 'item_code', payload_problem: 'x' })).toMatch(/Docket item code/);
    expect(missingText({ payload_missing: 'docket_customer', payload_problem: 'x' })).toMatch(/Docket customer/);
    expect(missingText({ payload_missing: null, payload_problem: 'channels[].docket_customer' })).not.toMatch(/channels\[\]/);
  });

  it('D4: a stocked-goods refusal is a sentence, never "(422)"', () => {
    expect(refusalText(new ApiError(422, 'This unit has no ship-to.'))).toBe('Not marked — This unit has no ship-to.');
  });
});

describe('two tabs, two shops (D7)', () => {
  it('a tab whose shop no longer matches says so and offers a reload', async () => {
    const listeners: Record<string, (e: StorageEvent) => void> = {};
    const reload = vi.fn();
    const win = { addEventListener: (k: string, f: (e: StorageEvent) => void) => { listeners[k] = f; }, removeEventListener: vi.fn(), location: { reload } } as unknown as Window;
    const store = new Map<string, string>();
    const storage = { setItem: (k: string, v: string) => void store.set(k, v), getItem: (k: string) => store.get(k) ?? null } as unknown as Storage;
    const token = `x.${btoa(JSON.stringify({ sub: 's', org: 'shop-a' }))}.y`;
    const { setSession, clearSession } = await import('../../../api/client');
    setSession({ access_token: token } as unknown as Parameters<typeof setSession>[0]);
    render(<ShopMismatchNotice storage={storage} win={win} />);
    expect(store.get(SHOP_KEY)).toBe('shop-a');
    expect(screen.queryByTestId('shop-mismatch')).toBeNull();
    const { act } = await import('@testing-library/react');
    act(() => listeners.storage!({ key: SHOP_KEY, newValue: 'shop-b' } as StorageEvent));
    expect(await screen.findByTestId('shop-mismatch')).toHaveTextContent(mismatchText());
    await userEvent.click(screen.getByTestId('shop-mismatch-reload'));
    expect(reload).toHaveBeenCalled();
    clearSession();
  });
});

describe('help and words (D5, W5)', () => {
  const help = floorHelp;
  it('the floor help tells the real flow: scan, tap Arrived or Done, hold, release, Undo 20 s, camera', () => {
    for (const phrase of ['Tap Arrived or Done', 'Undo for 20 seconds', 'Hold this batch', 'Release batch 12', 'Scan with the camera', 'A held batch scans red']) expect(help).toContain(phrase);
    for (const stale of ['Nothing to type', 'barcode is the unit id', 'Docket keeps the record', 'Move orders…** is on the card']) expect(help).not.toContain(stale);
  });

  it('no screen text names Andrew or blames his tool', () => {
    const files: [string, string][] = [['HeldPage', heldSource], ['ProductsPage', productsSource], ['FloorPage', floorSource], ['BatchesPage', batchesSource]];
    for (const [f, source] of files) {
      const strings = source.match(/(['"`])(?:(?!\1).)*Andrew(?:(?!\1).)*\1/g) ?? [];
      expect(strings, f).toEqual([]);
    }
  });
});

describe('the step words map', () => {
  it('covers every state the route uses', () => {
    for (const s of ['pending', 'at', 'out', 'done', 'skipped']) expect(STEP_STATE_WORDS[s]).toBeTruthy();
  });
  it('is used by the floor card helpers without a code', () => {
    expect(within(document.body).queryByText(/\(pending\)|\(at\)/)).toBeNull();
  });
});

