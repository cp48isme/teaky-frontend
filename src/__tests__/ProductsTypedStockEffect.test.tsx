import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, setSession } from '../api/client';
import { listSpecLibrary } from '../api/production';
import { resetProductionShell } from '../hooks/useProductionShell';
import ProductsPage, { DROPDOWN_STOCK_EFFECT, TYPED_STOCK_EFFECT } from '../pages/production/ProductsPage';
import type { SpecLibraryRow } from '../types/production';

/** Guardian 22 Dec 2026 08:40 item 7 (review 50 FLAG 2): where staff type a
 * stock, one line says it is written at once and can make an open batch
 * refuse at Push out. */

function token(roles: string[]): string {
  const payload = btoa(JSON.stringify({ sub: 'u-me', roles, org: 'o1' })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

const noStock: SpecLibraryRow = { product_key: 'STA-1', product_name: '', value: '', not_batched: false, source: null, asserted_by_id: null, asserted_by: null, asserted_at: null, evidence: [], prior_units: 0, agrees: null };

vi.mock('../api/production', () => ({
  listSpecLibrary: vi.fn(() => Promise.resolve([])),
  getSpecHistory: vi.fn(() => Promise.resolve([])),
  getPressRunConfig: vi.fn(() => Promise.resolve({ docket_item_codes: {} })),
  correctStock: vi.fn(),
  markNotBatched: vi.fn(),
}));
vi.mock('../components/production/ShippingDefaults', () => ({ default: () => null, SHIPPING_DEFAULTS_ANCHOR: 'shipping-defaults' }));
vi.mock('../api/releaseUnits', () => ({ getHeldCounts: vi.fn(() => Promise.resolve({ orders: 0, lines: 0, batches: 0 })) }));
vi.mock('../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

beforeEach(() => {
  resetProductionShell();
  setSession({ access_token: token(['printer_admin']), token_type: 'bearer', expires_in: 900 });
  vi.mocked(listSpecLibrary).mockResolvedValue([noStock]);
});
afterEach(() => {
  cleanup();
  clearSession();
  vi.clearAllMocks();
});

describe('the line beside a typed stock', () => {
  it('says a typed stock is saved when Use it is pressed and can make an open batch refuse at Push out', async () => {
    render(
      <MemoryRouter>
        <ProductsPage />
      </MemoryRouter>,
    );
    const input = await screen.findByLabelText('Another stock for STA-1');
    const row = input.closest('[data-testid="product-row"]') as HTMLElement;
    expect(within(row).queryByTestId('typed-stock-effect')).toBeNull();
    fireEvent.change(input, { target: { value: '120#' } });
    expect(within(row).getByTestId('typed-stock-effect').textContent).toBe('A typed stock is saved when you press Use it, and can make an open batch refuse at Push out.');
    expect(TYPED_STOCK_EFFECT).toBe('A typed stock is saved when you press Use it, and can make an open batch refuse at Push out.');
  });
});

/** Guardian 22 Dec 2026 15:20 G5: the stock dropdown writes on change, so its
 * line is said beside it before any change, in the Guardian's words. */
describe('the line beside the stock dropdown', () => {
  it('says a change there is saved at once and can make an open batch refuse at Push out', async () => {
    render(
      <MemoryRouter>
        <ProductsPage />
      </MemoryRouter>,
    );
    const select = await screen.findByLabelText('Stock for STA-1');
    const row = select.closest('[data-testid="product-row"]') as HTMLElement;
    expect(within(row).getByTestId('dropdown-stock-effect').textContent).toBe(
      'Changing a stock here is saved at once and can make an open batch refuse at Push out.',
    );
    expect(DROPDOWN_STOCK_EFFECT).toBe('Changing a stock here is saved at once and can make an open batch refuse at Push out.');
  });
});
