import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductionLayout from '../../production/ProductionLayout';
import SettingsLayout from '../../../pages/settings/SettingsLayout';
import LegacyRedirect from '../../LegacyRedirect';
import { clearSession, setSession } from '../../../api/client';
import { resetCurrentUser } from '../../../lib/currentUser';
import { HOTEL_ORDERS_ROOT, PORTALS_ROOT, hotelOrderPath, redirectedLegacyPath } from '../../../lib/settingsPaths';

/** One shell, 2 of 5 (rev 49 item 1): the customers' portals and the hotel
 * orders are Settings pages inside the floor shell; the old addresses redirect;
 * a shop without a floor (the server's has_floor) sees Settings alone. */

vi.mock('../../../hooks/useProductionShell', () => ({ useProductionShell: () => ({ name: 'Shot Shop', mark: { source: 'teaky', url: '', alt: 'Teaky' } }) }));
vi.mock('../../../api/auth', () => ({ getMe: vi.fn(), logout: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));
import { getMe } from '../../../api/auth';

function tokenWith(roles: string[], sub = 'user-1'): string {
  const b64 = (s: string) => btoa(s).replace(/=+$/, '');
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ sub, roles }))}.sig`;
}
const me = (roles: string[], has_floor: boolean) => ({ id: 'user-1', email: 'x@example.com', display_name: null, organization_id: 'o', roles, home: has_floor ? '/production/batches' : '/dashboard', has_floor });

function Shell() {
  return (
    <Routes>
      <Route
        path="/production/settings"
        element={
          <ProductionLayout readOnly={false}>
            <SettingsLayout />
          </ProductionLayout>
        }
      >
        <Route path="portals" element={<div data-testid="tab-body">portals body</div>} />
        <Route path="portals/:portalId" element={<div data-testid="tab-body">portal body</div>} />
        <Route path="hotel-orders" element={<div data-testid="tab-body">hotel orders body</div>} />
      </Route>
      <Route path="/production/orders/:orderId" element={<div data-testid="order-body">order body</div>} />
      <Route path="/portals/*" element={<LegacyRedirect />} />
      <Route path="/portals" element={<LegacyRedirect />} />
      <Route path="/orders/*" element={<LegacyRedirect />} />
      <Route path="/orders" element={<LegacyRedirect />} />
    </Routes>
  );
}

describe('one shell: portals and hotel orders as Settings pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCurrentUser();
    setSession({ access_token: tokenWith(['printer_admin']), token_type: 'bearer', expires_in: 900 });
  });
  afterEach(() => clearSession());

  it('the Settings tabs end with Portals and Hotel orders, inside the floor shell', async () => {
    vi.mocked(getMe).mockResolvedValue(me(['printer_admin'], true));
    render(<MemoryRouter initialEntries={[PORTALS_ROOT]}><Shell /></MemoryRouter>);
    const tabs = Array.from(screen.getByRole('navigation', { name: 'Settings' }).querySelectorAll('a')).map((a) => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(tabs.slice(-2)).toEqual([['Portals', PORTALS_ROOT], ['Hotel orders', HOTEL_ORDERS_ROOT]]);
    expect(screen.getByRole('navigation', { name: 'Production' })).toBeInTheDocument();
    expect(screen.getByTestId('tab-body')).toHaveTextContent('portals body');
  });

  it('the old addresses redirect: /portals, a portal, the order list, an order (query kept)', async () => {
    expect(redirectedLegacyPath('/portals')).toBe(PORTALS_ROOT);
    expect(redirectedLegacyPath('/portals/p-1/products', '?a=1')).toBe(`${PORTALS_ROOT}/p-1/products?a=1`);
    expect(redirectedLegacyPath('/orders')).toBe(HOTEL_ORDERS_ROOT);
    expect(redirectedLegacyPath('/orders/new')).toBe(`${HOTEL_ORDERS_ROOT}/new`);
    expect(redirectedLegacyPath('/orders/o-1', '', '#order-files')).toBe('/production/orders/o-1#order-files');
    expect(redirectedLegacyPath('/elsewhere')).toBeNull();
    vi.mocked(getMe).mockResolvedValue(me(['printer_admin'], true));
    render(<MemoryRouter initialEntries={['/orders/o-1']}><Shell /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('order-body')).toBeInTheDocument());
  });

  it('a hotel order opens on the floor order page with the list as the way back', () => {
    expect(hotelOrderPath('o-1')).toBe(`/production/orders/o-1?from=${encodeURIComponent(HOTEL_ORDERS_ROOT)}`);
  });

  it('a shop without a floor (has_floor false) gets Settings alone in the floor sidebar', async () => {
    vi.mocked(getMe).mockResolvedValue(me(['printer_admin'], false));
    render(<MemoryRouter initialEntries={[PORTALS_ROOT]}><Shell /></MemoryRouter>);
    await waitFor(() => expect(getMe).toHaveBeenCalled());
    const nav = screen.getByRole('navigation', { name: 'Production' });
    await waitFor(() => expect(Array.from(nav.querySelectorAll('a')).map((a) => a.textContent?.trim())).toEqual(['← Dashboard', 'Settings', 'Account · sign out']));
  });

  it('a shop with a floor keeps every floor page and Settings', async () => {
    vi.mocked(getMe).mockResolvedValue(me(['printer_admin'], true));
    render(<MemoryRouter initialEntries={[PORTALS_ROOT]}><Shell /></MemoryRouter>);
    await waitFor(() => expect(getMe).toHaveBeenCalled());
    const nav = screen.getByRole('navigation', { name: 'Production' });
    await waitFor(() => expect(Array.from(nav.querySelectorAll('a')).map((a) => a.textContent?.trim())).toContain('Batches'));
    expect(Array.from(nav.querySelectorAll('a')).map((a) => a.textContent?.trim())).toContain('Settings');
  });
});
