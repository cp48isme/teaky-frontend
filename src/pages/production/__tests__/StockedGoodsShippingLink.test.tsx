import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/client';
import StockedGoodsPage, { SHIPPING_DEFAULTS_PATH, needsShippingDefaults } from '../StockedGoodsPage';
import { resetProductionShell } from '../../../hooks/useProductionShell';
import type { StockedGoodsUnit } from '../../../types/production';

/** Rev 48 walk (30 Nov 2026), item 8: when Mark picked is refused because the
 * shop's shipping defaults are blank, the refusal links to where they are
 * set; any other refusal does not. */

const unit: StockedGoodsUnit = {
  unit_id: 'u-sg-1', order_id: 'o1', po: 'W700002', order_number: 'ORD-1', customer: 'Sprouts', received_at: '2026-11-20T10:00:00Z', age_seconds: 3 * 86400,
  lines: [{ line_item_id: 'l1', product: 'PLU1020', product_name: 'Plush bear, 6 pack', quantity: 1, pack_size: 6 }],
  mixed_po: false, picked_at: null, picked_by_id: null, shipping_csv: null,
};
const markPicked = vi.fn((_unitId: string, _confirm: boolean) => Promise.reject(new ApiError(409, 'the shipping row cannot be written: shipping_csv.ups_account is blank; shipping_csv.billing_option is blank; shipping_csv.service_type is blank')));
vi.mock('../../../api/production', () => ({
  listStockedGoodsUnits: vi.fn(() => Promise.resolve([unit])),
  markPicked: (...a: unknown[]) => markPicked(...(a as [string, boolean])),
  downloadShippingCsv: vi.fn(() => Promise.resolve()),
  listBatches: vi.fn(() => Promise.resolve([])),
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards' })),
}));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(() => Promise.resolve(null)), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'Single Source US', mark: { url: 'https://app.example/logo.png', alt: 'Single Source US', source: 'shop_profile' } })) }));
vi.mock('../../../hooks/useSelfServeOnboarding', () => ({ useSelfServeOnboarding: () => ({ selfServe: false }) }));

beforeEach(() => {
  resetProductionShell();
  markPicked.mockClear();
});

describe('the stocked goods refusal for blank shipping defaults', () => {
  it('links to the shipping defaults block on Products', async () => {
    render(
      <MemoryRouter>
        <StockedGoodsPage readOnly={false} />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('stocked-unit-u-sg-1');
    await userEvent.click(within(card).getByTestId('mark-picked'));
    const refusal = await within(card).findByTestId('mark-picked-refusal');
    expect(refusal).toHaveTextContent('Not marked — the shipping row cannot be written: shipping_csv.ups_account is blank');
    expect(within(refusal).getByTestId('shipping-defaults-link')).toHaveAttribute('href', '/production/products#shipping-defaults');
    expect(markPicked).toHaveBeenCalledWith('u-sg-1', false);
  });

  it('offers no link on another refusal', async () => {
    markPicked.mockImplementationOnce(() => Promise.reject(new ApiError(409, 'PO W700002 was already marked picked on 2026-11-23 18:00Z.')));
    render(
      <MemoryRouter>
        <StockedGoodsPage readOnly={false} />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('stocked-unit-u-sg-1');
    await userEvent.click(within(card).getByTestId('mark-picked'));
    const refusal = await within(card).findByTestId('mark-picked-refusal');
    expect(within(refusal).queryByTestId('shipping-defaults-link')).toBeNull();
  });

  it('decides on the server wording alone', () => {
    expect(needsShippingDefaults('Not marked — the shipping row cannot be written: x')).toBe(true);
    expect(needsShippingDefaults('Not marked — PO W1 has no ship-to the shipping row can carry.')).toBe(false);
    expect(SHIPPING_DEFAULTS_PATH).toBe('/production/products#shipping-defaults');
  });
});
