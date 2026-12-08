import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HeldPage from '../HeldPage';
import { inDocketManagerWords } from '../../../lib/held';
import type { HeldQueueEntry } from '../../../types/releaseUnit';

/** qm56 (Fable, 8 Dec 2026, tier 1 staff wording): the Held row of an order a
 * person recorded as already in DocketManager says so, with who recorded it,
 * so nobody chases it. Staff see it on the row; a read-only sign-in sees the
 * same words as text, with no control. The holds are not closed. */

const WORDS = 'In DocketManager as #91111, recorded by Alyssa Moore';

const recorded: HeldQueueEntry = {
  unit_id: 'u-1', kind: 'shipment', source_order_id: 'o1', order_number: 'ORD-1', reference: 'ORD-1', release_state: null, age_seconds: 3600,
  open_holds: [{ hold_id: 'h-1', reason: 'stock_unknown', detail: null, line_item_id: 'l1', case_key: 'product_key:KU-MED-BC2', prior_decision: null }],
  in_docketmanager: { docket_order_number: '91111', recorded_by: 'Alyssa Moore' },
};
const notRecorded: HeldQueueEntry = {
  unit_id: 'u-2', kind: 'shipment', source_order_id: 'o2', order_number: 'ORD-2', reference: 'ORD-2', release_state: null, age_seconds: 3600,
  open_holds: [{ hold_id: 'h-2', reason: 'needs_price', detail: null, line_item_id: 'l2', case_key: 'line_item:l2', prior_decision: null }],
  in_docketmanager: null,
};

vi.mock('../../../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => Promise.resolve([recorded, notRecorded])),
  clearUnitHold: vi.fn(),
  splitHoldOnce: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({
  listPrinterOrders: vi.fn(() =>
    Promise.resolve([
      { id: 'o1', order_number: 'ORD-1', po_number: 'PO-1', line_items: [{ id: 'l1', product_name: 'KU Med BC', product_sku: 'KU-MED-BC2', quantity: 1, pack_size: 250 }] },
      { id: 'o2', order_number: 'ORD-2', po_number: 'PO-2', line_items: [{ id: 'l2', product_name: 'Card', product_sku: 'CARD', quantity: 1, pack_size: 250 }] },
    ]),
  ),
}));
vi.mock('../../../api/production', () => ({
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  getProductionSettings: vi.fn(() => Promise.resolve({ split_when_unplaceable: false, gang_whole_orders: true, hold_age_days: 2, shop_name: 'Single Source', timezone: 'America/Chicago' })),
  updateProductionSettings: vi.fn(),
  getSpecSuggestion: vi.fn(() => Promise.resolve({ product_key: 'KU-MED-BC2', library: null, proposals: [], history: [], leading_source: null, leading_value: null, agrees: null })),
  pullTaylorNow: vi.fn(),
}));
vi.mock('../../../api/organizations', () => ({
  getMyOrganization: vi.fn(() => Promise.resolve({ id: 'org', name: 'Single Source US' })),
  getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'org', name: 'Single Source US', mark: { url: 'https://x/email/teaky-logo.png', alt: 'Teaky', source: 'teaky' } })),
}));

describe('inDocketManagerWords', () => {
  it('names the number and who recorded it, or nothing', () => {
    expect(inDocketManagerWords(recorded)).toBe(WORDS);
    expect(inDocketManagerWords(notRecorded)).toBeNull();
    expect(inDocketManagerWords({})).toBeNull();
  });
});

describe('Held: an order recorded as already in DocketManager', () => {
  it('shows staff the words on its row, and only on its row', async () => {
    render(
      <MemoryRouter>
        <HeldPage readOnly={false} />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('decision-stock_unknown');
    expect(within(card).getByTestId('held-in-docketmanager')).toHaveTextContent(WORDS);
    const other = await screen.findByTestId('decision-needs_price');
    expect(within(other).queryByTestId('held-in-docketmanager')).toBeNull();
    expect(screen.getAllByTestId('held-in-docketmanager')).toHaveLength(1);
  });

  it('shows a read-only sign-in the same words as text, with no control', async () => {
    render(
      <MemoryRouter>
        <HeldPage readOnly />
      </MemoryRouter>,
    );
    const note = await screen.findByTestId('queue-row-in-docketmanager');
    expect(note).toHaveTextContent(WORDS);
    expect(within(note).queryByRole('button')).toBeNull();
    expect(within(note).queryByRole('link')).toBeNull();
    expect(within(note).queryByRole('textbox')).toBeNull();
    expect(screen.getAllByTestId('queue-row-in-docketmanager')).toHaveLength(1);
  });
});
