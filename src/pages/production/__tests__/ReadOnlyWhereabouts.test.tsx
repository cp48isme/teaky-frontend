import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import WhereaboutsPage from '../WhereaboutsPage';
import type { OrderWhereabouts } from '../../../types/whereabouts';

/** Clayton (14 Dec 2026 11:22, item 5): a read-only sign-in's whereabouts
 * page prints no tags, no last scan, no scanner or station on a scan and no
 * pusher on a push. The backend gives that sign-in none of them; the page
 * prints none even when handed them. Staff read all of them as before. */

const scan = { at: '2026-12-10T15:00:00Z', scan: 'arrived', position: 1, step: 'Press', scanned_by: 'Dana Okafor', station: 'Press 2' };
const whereabouts: OrderWhereabouts = {
  order_id: 'o1', order_ref: 'W7001', order_number: 'ORD-1', channel: 'taylor', customer: 'Sprouts', placed_at: '2026-12-09T15:00:00Z', status: 'approved', release_state: null, tags: ['call Pat first'],
  business_entity: 'single_source', business_entity_ref: { id: 'e-ss', code: 'single_source', name: 'Single Source RGI' },
  lines: [], shipped: null, last_scan: scan, waiting_on: [],
  pushes: [{ unit_id: 'u-101', at: '2026-12-10T16:00:00Z', by: 'Lee Marchetti', outcome: 'recorded', docket_number: '18502' }],
  units: [
    { unit_id: 'u-101', reference: 'Batch 101', ordinal: 101, kind: 'production', formation: 'gang', release_state: null, scan_code: 'K7M2Q9XA', docket_number: '18502', business_entity: 'single_source', pushed_at: null, cancelled_at: null, line_item_ids: ['l1'], location: { state: 'none', position: null, step: '', since: null }, scans: [scan], holds: [] },
  ],
};

vi.mock('../../../api/whereabouts', () => ({ getOrderWhereabouts: vi.fn(() => Promise.resolve(whereabouts)) }));
vi.mock('../../../api/releaseUnits', () => ({ getHeldCounts: vi.fn(() => Promise.resolve({ orders: 0, lines: 0, batches: 0 })) }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

function mount(readOnly: boolean) {
  return render(
    <MemoryRouter initialEntries={['/production/orders/o1/whereabouts']}>
      <Routes>
        <Route path="/production/orders/:orderId/whereabouts" element={<WhereaboutsPage readOnly={readOnly} />} />
      </Routes>
    </MemoryRouter>,
  );
}

const headers = (table: HTMLElement) => within(table).getAllByRole('columnheader').map((h) => h.textContent);

describe('the whereabouts page', () => {
  it('prints no tags, last scan, scanner, station or pusher for a read-only sign-in', async () => {
    mount(true);
    const scans = await screen.findByTestId('scans-table');
    expect(headers(scans)).toEqual(['When', 'Unit', 'Scan', 'Step']);
    expect(scans).toHaveTextContent('arrived');
    expect(scans).toHaveTextContent('1 Press');
    expect(screen.queryByText('Tags')).toBeNull();
    expect(screen.queryByText('Last scan')).toBeNull();
    for (const hidden of ['call Pat first', 'Dana Okafor', 'Press 2', 'Lee Marchetti']) {
      expect(document.body).not.toHaveTextContent(hidden);
    }
    const pushes = screen.getByRole('heading', { name: 'Pushes to Docket' }).parentElement!;
    expect(pushes).toHaveTextContent('recorded · Docket 18502');
    expect(pushes).not.toHaveTextContent('by');
  });

  it('prints all of them for staff', async () => {
    mount(false);
    const scans = await screen.findByTestId('scans-table');
    expect(headers(scans)).toEqual(['When', 'Unit', 'Scan', 'Step', 'By', 'Station']);
    expect(scans).toHaveTextContent('Dana Okafor');
    expect(scans).toHaveTextContent('Press 2');
    expect(screen.getByText('Tags').parentElement).toHaveTextContent('call Pat first');
    expect(screen.getByText('Last scan').parentElement).toHaveTextContent('arrived 1 Press by Dana Okafor at Press 2');
    expect(screen.getByRole('heading', { name: 'Pushes to Docket' }).parentElement).toHaveTextContent('recorded · Docket 18502 · by Lee Marchetti');
  });
});
