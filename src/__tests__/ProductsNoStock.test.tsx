import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, clearSession, setSession } from '../api/client';
import { correctStock, listSpecLibrary } from '../api/production';
import { resetProductionShell } from '../hooks/useProductionShell';
import ProductsPage, { closeStock, closeStockLine } from '../pages/production/ProductsPage';
import type { SpecAssertion, SpecLibraryRow } from '../types/production';

/** The stock fix, part 1 (backend PR 2; Clayton, 14 Dec 2026 batch item 8 and
 * 15 Dec batch 2 item 2): Products lists a product waiting to go on a sheet
 * with no stock as "unknown — choose a stock", and every row takes a typed
 * "Another stock" with "Use it". A typed stock close to one the shop already
 * uses gets one line: "{typed} is close to {existing}, which this shop
 * already uses. Use {existing}?". A blank is refused by the server: "A stock
 * can't be blank. Nothing was changed." */

const BLANK = "A stock can't be blank. Nothing was changed.";

function token(roles: string[]): string {
  const payload = btoa(JSON.stringify({ sub: 'u-me', roles, org: 'o1' })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

const known: SpecLibraryRow = { product_key: 'UHBC', product_name: '', value: '80#', not_batched: false, source: 'import', asserted_by_id: null, asserted_by: null, asserted_at: '2026-11-16T00:00:00Z', evidence: [], prior_units: 3, agrees: true };
const noStock: SpecLibraryRow = { product_key: 'STA-1', product_name: '', value: '', not_batched: false, source: null, asserted_by_id: null, asserted_by: null, asserted_at: null, evidence: [], prior_units: 0, agrees: null };

vi.mock('../api/production', () => ({
  listSpecLibrary: vi.fn(() => Promise.resolve([])),
  getSpecHistory: vi.fn(() => Promise.resolve([])),
  getPressRunConfig: vi.fn(() => Promise.resolve({ docket_item_codes: { '80#': '18503' } })),
  correctStock: vi.fn(),
  markNotBatched: vi.fn(),
}));
vi.mock('../components/production/ShippingDefaults', () => ({ default: () => null, SHIPPING_DEFAULTS_ANCHOR: 'shipping-defaults' }));
vi.mock('../api/releaseUnits', () => ({ getHeldCounts: vi.fn(() => Promise.resolve({ orders: 0, lines: 0, batches: 0 })) }));
vi.mock('../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

function page() {
  return render(
    <MemoryRouter>
      <ProductsPage />
    </MemoryRouter>,
  );
}

function assertion(value: string): SpecAssertion {
  return { id: 'a1', organization_id: 'o1', product_key: 'STA-1', attribute: 'stock', value, source: 'person', asserted_by_id: 'u-me', asserted_at: '2026-12-15T00:00:00Z', evidence: [], superseded_by: null } as SpecAssertion;
}

beforeEach(() => {
  resetProductionShell();
  setSession({ access_token: token(['printer_admin']), token_type: 'bearer', expires_in: 900 });
  vi.mocked(listSpecLibrary).mockResolvedValue([known, noStock]);
});
afterEach(() => {
  cleanup();
  clearSession();
  vi.clearAllMocks();
});

describe('a typed stock close to an existing one', () => {
  it('names the existing stock for a different spelling only', () => {
    expect(closeStock('80 #', ['80#', '100#'])).toBe('80#');
    expect(closeStock(' 80# ', ['80#'])).toBeNull();
    expect(closeStock('120#', ['80#'])).toBeNull();
    expect(closeStock('   ', ['80#'])).toBeNull();
    expect(closeStockLine('80 #', '80#')).toBe('80 # is close to 80#, which this shop already uses. ');
  });
});

describe('Products and a product with no stock', () => {
  it('lists it as unknown and counts it', async () => {
    page();
    const rows = await screen.findAllByTestId('product-row');
    const row = rows.find((r) => within(r).queryByText('STA-1'));
    expect(row).toBeDefined();
    const select = within(row as HTMLElement).getByLabelText('Stock for STA-1') as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(within(row as HTMLElement).getByRole('option', { name: 'unknown — choose a stock' })).toBeTruthy();
    expect(screen.getByText(/2 products · 1 without a stock/)).toBeTruthy();
    // Details of a row with nothing asserted: no source, no time.
    fireEvent.click(within(row as HTMLElement).getByRole('button', { name: 'Details of STA-1' }));
    expect(await screen.findByTestId('product-details')).toBeTruthy();
  });

  it('writes a typed stock with Use it, as typed', async () => {
    vi.mocked(correctStock).mockResolvedValue(assertion('120#'));
    page();
    const input = await screen.findByLabelText('Another stock for STA-1');
    fireEvent.change(input, { target: { value: ' 120# ' } });
    const row = input.closest('[data-testid="product-row"]') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Use it' }));
    await waitFor(() => expect(correctStock).toHaveBeenCalledWith('STA-1', ' 120# ', 'ruled on Products'));
    expect(await screen.findByRole('status')).toHaveTextContent('STA-1: stock 120# — recorded against the product as your ruling');
  });

  it('offers the existing stock in one line when the typed one is close to it', async () => {
    vi.mocked(correctStock).mockResolvedValue(assertion('80#'));
    page();
    const input = await screen.findByLabelText('Another stock for STA-1');
    fireEvent.change(input, { target: { value: '80 #' } });
    const line = await screen.findByTestId('close-stock');
    expect(line.textContent).toBe('80 # is close to 80#, which this shop already uses. Use 80#?');
    fireEvent.click(within(line).getByRole('button', { name: 'Use 80#?' }));
    await waitFor(() => expect(correctStock).toHaveBeenCalledWith('STA-1', '80#', 'ruled on Products'));
  });

  it("shows the server's refusal of a blank stock in its own words", async () => {
    vi.mocked(correctStock).mockRejectedValue(new ApiError(422, BLANK));
    page();
    const input = await screen.findByLabelText('Another stock for STA-1');
    fireEvent.change(input, { target: { value: '   ' } });
    const row = input.closest('[data-testid="product-row"]') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Use it' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(`STA-1: ${BLANK}`);
  });
});
