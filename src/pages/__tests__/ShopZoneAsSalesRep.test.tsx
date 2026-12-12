import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PrinterOrdersPage from '../PrinterOrdersPage';
import { AuthProvider } from '../../contexts/AuthContext';
import { ShopTimezoneProvider } from '../../contexts/ShopTimezoneContext';
import { clearSession, setSession } from '../../api/client';
import { getProductionShell } from '../../api/organizations';
import { SHELL_RETRY_DELAYS_MS, resetProductionShell } from '../../hooks/useProductionShell';
import { shopLocale } from '../../lib/shopTime';

/** Dates PR 2 (13 Dec 2026), Fable's question: does a reader who is not
 * production staff get the shop's zone? A sales_rep reads the Orders list
 * (GET /orders) and GET /organizations/me/shell ("authenticated" in the access
 * matrix), so the real provider loads the zone and the Placed column shows
 * the shop's day: 8 Dec for a Chicago shop, with the browser in Tokyo (9 Dec). */

const AT = '2026-12-09T03:44:00Z';
const CHICAGO = 'America/Chicago';
const BROWSER = 'Asia/Tokyo';

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  // The silent refresh on load answers "signed in" without a cookie round trip.
  bootstrapSession: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('../../api/organizations', () => ({
  getProductionShell: vi.fn(() =>
    Promise.resolve({ organization_id: 'org-1', name: 'Single Source US', mark: { source: 'teaky', url: '', alt: 'Teaky' }, shop_timezone: 'America/Chicago' }),
  ),
}));
vi.mock('../../api/orders', () => ({
  listPrinterOrders: vi.fn(() =>
    Promise.resolve([{ id: 'o1', order_number: 'ORD-41BD4C83', rgi_order_number: null, portal_id: 'p1', placed_at: AT, line_items: [{}], total: '75.00', status: 'submitted' }]),
  ),
}));
vi.mock('../../api/portals', () => ({ listPortals: vi.fn(() => Promise.resolve([{ id: 'p1', name: 'The Raphael' }])) }));
vi.mock('../../api/releaseUnits', () => ({ listHeldQueue: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../lib/releaseCopy', () => ({ isHeld: () => false, describeRelease: () => null, RELEASE_LABELS: {} }));

function salesRepToken(): string {
  const b64 = (s: string) => btoa(s).replace(/=+$/, '');
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ sub: 'rep-1', org: 'org-1', roles: ['sales_rep'] }))}.sig`;
}

describe('a sales_rep reads the shop\'s day on the Orders list', () => {
  beforeEach(() => {
    resetProductionShell();
    vi.stubEnv('TZ', BROWSER);
    setSession({ access_token: salesRepToken(), token_type: 'bearer', expires_in: 900 });
  });
  afterEach(() => {
    clearSession();
    vi.unstubAllEnvs();
  });

  it('shows Placed as 8 Dec (Chicago), not the browser\'s 9 Dec', async () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(BROWSER);
    const shopDay = shopLocale(AT, CHICAGO, 'date');
    expect(shopDay).not.toBe(shopLocale(AT, BROWSER, 'date'));
    render(
      <AuthProvider>
        <ShopTimezoneProvider>
          <MemoryRouter>
            <PrinterOrdersPage />
          </MemoryRouter>
        </ShopTimezoneProvider>
      </AuthProvider>,
    );
    expect(await screen.findByText('ORD-41BD4C83')).toBeInTheDocument();
    await waitFor(() => expect(getProductionShell).toHaveBeenCalled());
    expect(await screen.findByText(shopDay)).toBeInTheDocument();
    expect(screen.queryByText(shopLocale(AT, BROWSER, 'date'))).toBeNull();
  });

  it('a shell read that fails once is tried again, and the date fills without a new sign-in', async () => {
    vi.mocked(getProductionShell).mockRejectedValueOnce(new Error('network'));
    const shopDay = shopLocale(AT, CHICAGO, 'date');
    render(
      <AuthProvider>
        <ShopTimezoneProvider>
          <MemoryRouter>
            <PrinterOrdersPage />
          </MemoryRouter>
        </ShopTimezoneProvider>
      </AuthProvider>,
    );
    expect(await screen.findByText('ORD-41BD4C83')).toBeInTheDocument();
    // The first read failed: no date yet, and never the browser's.
    expect(screen.queryByText(shopDay)).toBeNull();
    expect(screen.queryByText(shopLocale(AT, BROWSER, 'date'))).toBeNull();
    // The retry after SHELL_RETRY_DELAYS_MS[0] answers; same session, no remount.
    expect(await screen.findByText(shopDay, {}, { timeout: SHELL_RETRY_DELAYS_MS[0] + 2000 })).toBeInTheDocument();
    expect(vi.mocked(getProductionShell).mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
