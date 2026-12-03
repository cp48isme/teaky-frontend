import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import HeldPage from '../HeldPage';
import { forbiddenWordsIn } from '../../../lib/plainWords';
import type { HeldQueueEntry } from '../../../types/releaseUnit';

/** Ruling 4b (3 Dec 2026): a custom job whose order names no channel, or more
 * than one, is refused at push-out, never guessed. The refusal is the unit's
 * needs_config hold; Held shows it to a person in words, under Needs a
 * decision, with the order named. */

const sentence =
  "Order ORD-77: this custom job names more than one order channel (hotel portal, Taylor), so its Docket customer is not chosen; nothing was sent. The Docket customer comes from the order's channel: correct the order's channel, then push it out again.";

const held: HeldQueueEntry = {
  unit_id: 'u-9', kind: 'production', source_order_id: 'o77', order_number: 'ORD-77', reference: 'ORD-77-J1', release_state: null, age_seconds: 60,
  open_holds: [{ hold_id: 'h-9', reason: 'needs_config', detail: sentence, line_item_id: null, case_key: 'config:docket', prior_decision: null }],
} as unknown as HeldQueueEntry;

vi.mock('../../../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => Promise.resolve([held])),
  clearUnitHold: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({
  listPrinterOrders: vi.fn(() => Promise.resolve([{ id: 'o77', order_number: 'ORD-77', po_number: '', line_items: [{ id: 'l1', product_name: 'Launch banner', product_sku: 'WS-BANNER', quantity: 1, pack_size: 1 }] }])),
}));
vi.mock('../../../api/production', () => ({
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  getProductionSettings: vi.fn(() => Promise.resolve({ split_when_unplaceable: false, gang_whole_orders: true, hold_age_days: 2, shop_name: 'Single Source', timezone: 'America/Chicago' })),
  updateProductionSettings: vi.fn(),
  getSpecSuggestion: vi.fn(),
  pullTaylorNow: vi.fn(),
}));

describe('Held, a custom job refused for its Docket customer', () => {
  it('shows the refusal in words under Needs a decision, with the order named', async () => {
    render(
      <MemoryRouter>
        <HeldPage />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('decision-needs_config');
    expect(card).toHaveTextContent('Docket setup missing');
    expect(card).toHaveTextContent('ORD-77');
    expect(card).toHaveTextContent(sentence);
    expect(card.textContent ?? '').not.toContain('needs_config');
    expect(forbiddenWordsIn(card.textContent ?? '')).toEqual([]);
  });
});
