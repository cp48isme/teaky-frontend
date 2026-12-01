import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductsPage from '../ProductsPage';
import type { SpecLibraryRow } from '../../../types/production';

/** Rev 48.1 walk (30 Nov 2026), item 5: `/production/products#shipping-defaults`
 * landed on the product list. The block scrolled itself when its config came,
 * then the library's rows arrived above it and pushed it down. The page now
 * scrolls to the anchor again once the rows are in. */

const row = (key: string): SpecLibraryRow => ({
  product_key: key, value: '120#', not_batched: false, source: 'import', asserted_by_id: null, asserted_by: null,
  asserted_at: '2026-11-16T00:00:00Z', evidence: [], prior_units: 3, agrees: true,
});
let releaseRows: (rows: SpecLibraryRow[]) => void = () => undefined;
vi.mock('../../../api/production', () => ({
  listSpecLibrary: vi.fn(() => new Promise<SpecLibraryRow[]>((resolve) => { releaseRows = resolve; })),
  getPressRunConfig: vi.fn(() => Promise.resolve({ docket_item_codes: { '120#': '18502' } })),
  getPressRunConfigFull: vi.fn(() => Promise.resolve({ docket_item_codes: { '120#': '18502' }, shipping_csv: { ups_account: '', billing_option: '', service_type: '' } })),
  seedPressRunConfig: vi.fn(),
  correctStock: vi.fn(),
  markNotBatched: vi.fn(),
  getSpecHistory: vi.fn(() => Promise.resolve([])),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

describe('the shipping defaults anchor (rev 48.1 walk, item 5)', () => {
  const scrolls: string[] = [];
  beforeEach(() => {
    scrolls.length = 0;
    window.location.hash = '#shipping-defaults';
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) { scrolls.push((this as HTMLElement).id); };
  });
  afterEach(() => { window.location.hash = ''; });

  it('scrolls to the block once the config is in, and again once the library rows have loaded', async () => {
    render(
      <MemoryRouter>
        <ProductsPage />
      </MemoryRouter>,
    );
    await screen.findByTestId('shipping-defaults');
    await waitFor(() => expect(scrolls).toContain('shipping-defaults'));
    const beforeRows = scrolls.length;
    releaseRows([row('UHBC'), row('PLU1020'), row('GC-01')]);
    await screen.findByText('UHBC');
    await waitFor(() => expect(scrolls.length).toBeGreaterThan(beforeRows));
    expect(scrolls.every((id) => id === 'shipping-defaults')).toBe(true);
  });

  it('does not scroll when the URL has no anchor', async () => {
    window.location.hash = '';
    render(
      <MemoryRouter>
        <ProductsPage />
      </MemoryRouter>,
    );
    await screen.findByTestId('shipping-defaults');
    releaseRows([row('UHBC')]);
    await screen.findByText('UHBC');
    expect(scrolls).toEqual([]);
  });
});
