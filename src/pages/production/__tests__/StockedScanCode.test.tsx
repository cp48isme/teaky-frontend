import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import StockedGoodsPage from '../StockedGoodsPage';
import type { StockedGoodsUnit } from '../../../types/production';

/** D7 (5 Dec 2026): the stocked-goods page shows each unit's ticket scan
 * code, so the page and the floor scan name the same unit. */

const unit: StockedGoodsUnit = {
  unit_id: 'u-sg-1', order_id: 'o1', po: 'W700002', order_number: 'ORD-1', customer: 'Sprouts', received_at: '2026-11-20T10:00:00Z', age_seconds: 3 * 86400,
  lines: [{ line_item_id: 'l1', product: 'PLU1020', product_name: 'Plush bear, 6 pack', quantity: 1, pack_size: 6 }],
  mixed_po: false, picked_at: null, picked_by_id: null, shipping_csv: null, scan_code: 'K7M2Q9XA',
};
vi.mock('../../../api/production', () => ({
  listStockedGoodsUnits: vi.fn(() => Promise.resolve([unit])),
  markPicked: vi.fn(),
  downloadShippingCsv: vi.fn(),
  listBatches: vi.fn(() => Promise.resolve([])),
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards' })),
}));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(() => Promise.resolve(null)), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));
vi.mock('../../../hooks/useSelfServeOnboarding', () => ({ useSelfServeOnboarding: () => ({ selfServe: false }) }));

describe('stocked goods', () => {
  it('shows the unit\'s ticket scan code next to its PO', async () => {
    render(
      <MemoryRouter>
        <StockedGoodsPage readOnly={false} />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('stocked-scan-code')).toHaveTextContent('ticket K7M2Q9XA');
  });
});
