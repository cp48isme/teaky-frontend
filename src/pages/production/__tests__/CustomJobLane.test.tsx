import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AllChannelOrdersPage, { rowsFromOrders, rowsFromTaylor } from '../AllChannelOrdersPage';
import { laneText } from '../BatchPage';
import { clearSession, setSession } from '../../../api/client';
import { resetCurrentUser } from '../../../lib/currentUser';
import { resetProductionShell } from '../../../hooks/useProductionShell';
import { forbiddenWordsIn } from '../../../lib/plainWords';
import type { Order } from '../../../types/order';
import type { TaylorPoolLine } from '../../../types/production';

/** The custom job lane on screen (fulfillment lanes design, 3 Dec 2026;
 * DRAFT): All Channel Orders shows every lane in plain words — a custom job
 * is no longer shown as a press run — and filters by it; the batch page
 * names it in words. */

function token(sub: string, roles: string[]): string {
  const b64 = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ sub, roles }))}.sig`;
}

const taylorLine = (over: Partial<TaylorPoolLine>): TaylorPoolLine =>
  ({
    id: 'l1', po: 'W7001', line_no: 1, product: 'BC-80 Business card', quantity: 2, pack: 250, cards: 500, source_created_at: '2026-12-01T10:00:00Z', received_at: '2026-12-01T10:05:00Z',
    art_state: 'fetched', art_error: null, lane: '', customer: 'Sprouts', held_by: [], stock: '80#', line_item_id: null, order_number: null, canonical_state: 'raw', canonical_error: null, ...over,
  }) as unknown as TaylorPoolLine;

const pool = [
  taylorLine({}),
  taylorLine({ id: 'l2', po: 'W7002', product: 'TAG-0042 Hang tag', lane: 'stocked_goods', art_state: 'not_needed' }),
  taylorLine({ id: 'l3', po: 'W7003', product: 'WS_LAUNCH_BANNER Launch banner', lane: 'custom_job' }),
];

vi.mock('../../../api/production', () => ({
  getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards' })),
  listBatches: vi.fn(() => Promise.resolve([])),
  listTaylorPool: vi.fn(() => Promise.resolve(pool)),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/orders', () => ({ listPrinterOrders: vi.fn(() => Promise.resolve([])), listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), updateOrder: vi.fn() }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(() => Promise.resolve(null)), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'Single Source US', mark: { url: 'https://app.example/logo.png', alt: 'Single Source US', source: 'shop_profile' } })) }));
vi.mock('../../../hooks/useSelfServeOnboarding', () => ({ useSelfServeOnboarding: () => ({ selfServe: false }) }));
vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn(), ready: true, authenticated: true }), useOptionalAuth: () => ({ logout: vi.fn(), ready: true, authenticated: true }) }));
vi.mock('../../../api/auth', () => ({
  getMe: () => Promise.resolve({ id: 'u-me', email: 'staff@example.com', display_name: 'Shop Staff', organization_id: 'o', roles: ['printer_admin'] }),
  logout: () => Promise.resolve(),
}));

beforeEach(() => {
  localStorage.clear();
  clearSession();
  resetCurrentUser();
  resetProductionShell();
  setSession({ access_token: token('u-me', ['printer_admin']), token_type: 'bearer', expires_in: 900 });
});

describe('the custom job lane on All Channel Orders', () => {
  it('a custom job row keeps its lane instead of reading as a press run', () => {
    const now = new Date('2026-12-03T12:00:00Z');
    const rows = rowsFromTaylor(pool, now);
    expect(rows.map((r) => r.lane)).toEqual(['press_run', 'stocked_goods', 'custom_job']);
    const order = {
      id: 'o1', order_number: 'ORD-1', po_number: '', placed_at: '2026-12-01T10:00:00Z', release_state: null, tags: [], for_whom: null,
      line_items: [
        { id: 'li1', product_name: 'Napkins', product_sku: 'NAP-1', quantity: 1, pack_size: 1, lane: 'custom_job' },
        { id: 'li2', product_name: 'Cards', product_sku: 'BC-1', quantity: 1, pack_size: 250, lane: null },
      ],
    } as unknown as Order;
    expect(rowsFromOrders([order], [], now).map((r) => r.lane)).toEqual(['custom_job', 'press_run']);
  });

  it('every lane shows in words, the filter offers Custom job, and no raw code is on screen', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter>
        <AllChannelOrdersPage readOnly={false} />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getAllByTestId('lane').length).toBe(3));
    expect(screen.getAllByTestId('lane').map((e) => e.textContent).sort()).toEqual(['Custom job', 'Press run', 'Stocked goods']);
    await user.selectOptions(screen.getByLabelText('Lane'), 'Custom job');
    expect(screen.getAllByTestId('lane').map((e) => e.textContent)).toEqual(['Custom job']);
    expect(forbiddenWordsIn(container.textContent ?? '').filter((f) => ['press_run', 'stocked_goods', 'custom_job'].includes(f.rule.forbidden))).toEqual([]);
  });
});

describe('the custom job lane on the batch page', () => {
  it('names every lane in words', () => {
    expect(laneText('custom_job')).toBe('Custom job');
    expect(laneText('press_run')).toBe('Press run');
    expect(laneText('stocked_goods')).toBe('Stocked goods');
    expect(laneText('supplier_promo')).toBe('Supplier promo');
  });
});
