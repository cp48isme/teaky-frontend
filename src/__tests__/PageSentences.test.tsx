import { cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, setSession } from '../api/client';
import { GUIDE_PAGES, PAGE_SENTENCES, pageSentence } from '../lib/pageSentences';
import SettingsLayout from '../pages/settings/SettingsLayout';
import { resetProductionShell } from '../hooks/useProductionShell';
import type { BatchPage as BatchPageFacts } from '../types/batchPage';
import type { BatchSummary, PushOutPreview, SpecLibraryRow, StockedGoodsUnit } from '../types/production';
import type { HeldQueueEntry } from '../types/releaseUnit';
import type { OrderWhereabouts } from '../types/whereabouts';
import AllChannelOrdersPage from '../pages/production/AllChannelOrdersPage';
import BatchesPage from '../pages/production/BatchesPage';
import BatchPage from '../pages/production/BatchPage';
import HeldPage from '../pages/production/HeldPage';
import ProposalsPage from '../pages/production/ProposalsPage';
import StockedGoodsPage from '../pages/production/StockedGoodsPage';
import ProductsPage from '../pages/production/ProductsPage';
import FloorPage from '../pages/production/FloorPage';
import PushOutConfirmPage from '../pages/production/PushOutConfirmPage';
import WhereaboutsPage from '../pages/production/WhereaboutsPage';

/** Every page opens with its sentence (rev 49 dispatch, 30 Nov 2026, item 3):
 * each routed floor page renders exactly one sentence under its title, and
 * the settings hub one under its tab bar for the tab in view — the same
 * component, the words from `src/lib/pageSentences.ts` (provisional until the
 * Teaky Floor Guide's lines arrive). */

const ME = 'u-me';
function token(roles: string[], sub = ME): string {
  const payload = btoa(JSON.stringify({ sub, roles, org: 'o1' })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

const batch: BatchSummary = {
  unit_id: 'u-101', batch_number: 101, scan_code: 'TK-101', business_entities: ['SSUS'], tags: ['rush'], stock: 'BC 120#', channel: 'press_run', used: 8, capacity: 24, blanks: 16, half: false, full: false, orders: 3, lines: 8,
  channels: ['taylor'], oldest_line_ref: 'W7001', oldest_line_age_seconds: 2 * 86400, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null,
  fill_candidates: [{ order_ref: 'W7009', channel: 'taylor', stock: 'BC 120#', slots: 2, age_seconds: 3600, line_item_ids: ['l9'] }], fillable_slots: 2, line_item_ids: ['l1', 'l2'],
} as unknown as BatchSummary;
const pushedOut: BatchSummary = { ...batch, unit_id: 'u-102', batch_number: 102, blanks: 3, used: 21, docket_number: '18502', release_state: 'released', released_at: '2026-11-29T10:00:00Z', fill_candidates: [], fillable_slots: 0 } as unknown as BatchSummary;
const facts: BatchPageFacts = {
  summary: batch,
  lines: [{ line_item_id: 'l1', order_id: 'o1', order_ref: 'W7001', customer: 'Sprouts', product: 'BC standard', quantity: 2, pack_size: 250, cards: 500, lane: 'press_run', art_files: 1 }],
  job_ticket: null, sheet: null, lines_with_art: 1, docket_send_enabled: false, docket_host: null,
  audit: [{ id: 'a1', timestamp: '2026-11-25T09:00:00Z', action: 'release_unit_created', user_id: null, details: null }],
} as unknown as BatchPageFacts;
const preview: PushOutPreview = {
  unit_id: 'u-101', batch_number: 101, stock: '120#', used: 21, capacity: 24, blanks: 3, orders: 7, lines: 9, half: false, sheets_per_run: 250,
  docket_send_enabled: false, docket_host: null, existing_docket_number: null,
  payload: { service_name: 'Taylor Interface', service_transaction_id: 't', service_url: 'https://x', customer_id: '2908', customer_name: 'RGI Publications', contact_name: 'J', contact_phone: '', contact_email: '', order_id: '101', order_date: '11/6/2026', order_name: 'BC Batch120# 101', item_code: '18503', item_name: 'x', pos: ['W1'], cards: 500 },
  payload_xml: '<ImportOrderRequest/>', payload_sha256: 'abc', payload_problem: null, files: [],
} as unknown as PushOutPreview;
const heldEntry: HeldQueueEntry = {
  unit_id: 'u-1', kind: 'shipment', source_order_id: 'o1', order_number: 'ORD-1', reference: '13361-02', release_state: null, age_seconds: 172800, scan_code: 'TK-1', business_entity: 'SSUS',
  open_holds: [{ hold_id: 'h-1', reason: 'stock_unknown', detail: 'stock unknown for KU-MED-BC2', line_item_id: 'l1', case_key: 'product_key:KU-MED-BC2', prior_decision: null }],
} as unknown as HeldQueueEntry;
const specRow: SpecLibraryRow = { product_key: 'UHBC', value: '120#', not_batched: false, source: 'import', asserted_by_id: null, asserted_by: null, asserted_at: '2026-11-16T00:00:00Z', evidence: [], prior_units: 3, agrees: true };
const stocked: StockedGoodsUnit = {
  unit_id: 'u-sg-1', order_id: 'o1', po: 'W700002', order_number: 'ORD-1', customer: 'Sprouts', received_at: '2026-11-20T10:00:00Z', age_seconds: 3 * 86400,
  lines: [{ line_item_id: 'l1', product: 'PLU1020', product_name: 'Plush bear, 6 pack', quantity: 1, pack_size: 6 }], mixed_po: true, picked_at: null, picked_by_id: null, shipping_csv: null,
} as unknown as StockedGoodsUnit;
const where: OrderWhereabouts = {
  order_id: 'o1', order_ref: 'W7001', order_number: 'ORD-1', channel: 'taylor', customer: 'Sprouts', business_entity: 'SSUS', placed_at: '2026-11-20T10:00:00Z', status: 'placed', release_state: null, tags: [],
  lines: [{ line_item_id: 'l1', line_no: 1, product: 'BC standard', quantity: 2, pack_size: 250, cards: 500, scan_code: 'TK-1', shipment_unit_id: 'u-1', production_unit_id: 'u-101', art_source: 'none' }],
  units: [{ unit_id: 'u-1', kind: 'shipment', reference: 'W7001', formation: 'per_order', ordinal: 1, release_state: null, scan_code: 'TK-1', docket_number: null, business_entity: 'SSUS', pushed_at: null, cancelled_at: null, line_item_ids: ['l1'], location: { state: 'none', position: null, step: '', since: null }, scans: [{ at: '2026-11-21T10:00:00Z', scan: 'arrived', position: 1, step: 'Press', scanned_by: 'D.', station: 'Press' }], holds: [] }],
  pushes: [], shipped: null, last_scan: null, waiting_on: ['art'],
} as unknown as OrderWhereabouts;
const order = { id: 'o1', order_number: 'ORD-1', po_number: '13361-02', status: 'placed', created_at: '2026-11-20T10:00:00Z', customer_name: 'Sprouts', line_items: [{ id: 'l1', product_name: 'KU Med BC', product_sku: 'KU-MED-BC2', quantity: 1, pack_size: 250 }] };

vi.mock('../api/production', () => ({
  listBatches: vi.fn(() => Promise.resolve([batch, pushedOut])),
  markHalfBatch: vi.fn(),
  getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards', split_when_unplaceable: false, gang_whole_orders: true, hold_age_days: 2, shop_name: 'Single Source', timezone: 'America/Chicago' })),
  updateProductionSettings: vi.fn(),
  getTagRules: vi.fn(() => Promise.resolve({ customer_tags: [{ customer_match: 'Sprouts', channel: 'taylor', tags: ['rush'] }] })),
  updateTagRules: vi.fn(),
  getBatchPage: vi.fn(() => Promise.resolve(facts)),
  openJobTicket: vi.fn(),
  markBatchDone: vi.fn(),
  getPushOutPreview: vi.fn(() => Promise.resolve(preview)),
  pushOut: vi.fn(),
  listTaylorPool: vi.fn(() => Promise.resolve([])),
  getSpecSuggestion: vi.fn(() => Promise.resolve({ product_key: 'KU-MED-BC2', library: null, proposals: [], history: [], leading_source: null, leading_value: null, agrees: null })),
  pullTaylorNow: vi.fn(),
  listSpecLibrary: vi.fn(() => Promise.resolve([specRow])),
  getPressRunConfig: vi.fn(() => Promise.resolve({ docket_item_codes: { '120#': '18502' } })),
  getPressRunConfigFull: vi.fn(() => Promise.resolve({ docket_item_codes: { '120#': '18502' }, shipping_csv: { ups_account: '', billing_option: '', service_type: '' } })),
  updatePressRunConfig: vi.fn(),
  seedPressRunConfig: vi.fn(),
  correctStock: vi.fn(),
  markNotBatched: vi.fn(),
  getSpecHistory: vi.fn(() => Promise.resolve([])),
  listStockedGoodsUnits: vi.fn(() => Promise.resolve([stocked])),
  markPicked: vi.fn(),
  downloadShippingCsv: vi.fn(),
  getStationView: vi.fn(() => Promise.resolve(null)),
  listStationScans: vi.fn(() => Promise.resolve([])),
  scanArrived: vi.fn(),
  scanDone: vi.fn(),
  holdFromStation: vi.fn(),
}));
vi.mock('../api/orders', () => ({
  listPrinterOrders: vi.fn(() => Promise.resolve([order])),
  listShopTags: vi.fn(() => Promise.resolve({ tags: ['rush'] })),
  updateOrder: vi.fn(),
}));
vi.mock('../api/releaseUnits', () => ({
  listHeldQueue: vi.fn(() => Promise.resolve([heldEntry])),
  clearUnitHold: vi.fn(),
  splitHoldOnce: vi.fn(),
}));
vi.mock('../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../api/whereabouts', () => ({ getOrderWhereabouts: vi.fn(() => Promise.resolve(where)) }));
vi.mock('../api/organizations', () => ({
  getMyOrganization: vi.fn(() => Promise.resolve({ id: 'o1', name: 'Single Source US', is_managed: false })),
  updateMyOrganization: vi.fn(),
  getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o1', name: 'Single Source US', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })),
}));
vi.mock('../api/adminSurface', () => ({
  listAdminMembers: vi.fn(() => Promise.resolve([{ user_id: ME, email: 'me@shop.test', display_name: 'Me Admin', roles: ['printer_admin'], portal_assignments: [], reports_to: null, assigned_at: '2026-11-01T00:00:00Z', is_active: true, last_sign_in_at: null, open_sessions: 1 }])),
  getAdminSettings: vi.fn(() => Promise.resolve({ require_second_approver_floor: false, require_second_approver_admin: false })),
  updateAdminSettings: vi.fn(),
  listAdminProposals: vi.fn(() => Promise.resolve([])),
  proposeAdminAction: vi.fn(),
  approveAdminProposal: vi.fn(),
  declineAdminProposal: vi.fn(),
}));
vi.mock('../api/team', () => ({
  listMembers: vi.fn(() => Promise.resolve([{ user_id: 'u-other', email: 'other@example.com', display_name: 'Other Person', roles: ['sales_rep'], portal_assignments: [] }])),
  listInvitations: vi.fn(() => Promise.resolve([])),
  inviteMember: vi.fn(),
  revokeInvitation: vi.fn(),
  updateMember: vi.fn(),
  clearExpiredInvitation: vi.fn(),
}));
vi.mock('../api/companyProfiles', () => ({
  getCompanyProfileByOrg: vi.fn(() => Promise.resolve({ id: 'p1', organization_id: 'o1', website_url: null, logo_url: null, industry: null, description: null, phone: '555-0100', address_line1: null, address_line2: null, location_city: 'Austin', location_state: 'TX', location_country: null, postal_code: null, brand_colors: null, is_wizard_complete: true, created_at: '2026-11-19T00:00:00Z', updated_at: '2026-11-19T00:00:00Z' })),
  updateCompanyProfile: vi.fn(),
  createCompanyProfile: vi.fn(),
}));
vi.mock('../api/uploads', () => ({ uploadFile: vi.fn() }));
vi.mock('../hooks/useOrganizationId', () => ({ useOrganizationId: () => 'o1' }));
vi.mock('../hooks/useSelfServeOnboarding', () => ({ useSelfServeOnboarding: () => ({ selfServe: false }) }));
vi.mock('../api/audit', () => ({
  searchAuditTrail: vi.fn(() => Promise.resolve({ items: [{ id: 'a1', timestamp: '2026-11-25T09:00:00Z', user_id: ME, action: 'release_unit_created', resource_type: 'release_unit', resource_id: 'u-1', details: { kind: 'shipment' }, ip_address: null, correlation_id: null }], total: 1, page: 1, page_size: 25 })),
  getExportUrl: vi.fn(() => '/audit-trail/export'),
}));
vi.mock('../api/mis', () => ({
  getMISSettings: vi.fn(() => Promise.resolve({ mis_provider: null, mis_config: null })),
  updateMISSettings: vi.fn(),
  testMISConnection: vi.fn(),
  getQueueMappings: vi.fn(() => Promise.resolve({ queue_mapping: { 'Press 1': 'in_production' } })),
  updateQueueMappings: vi.fn(),
  getSyncLog: vi.fn(() => Promise.resolve([{ id: 's1', organization_id: 'o1', entity_type: 'order', entity_id: 'o1', external_id: '18502', action: 'push', status: 'ok', error_message: null, created_at: '2026-11-25T09:00:00Z' }])),
}));
vi.mock('../api/quickbooks', () => ({ getQuickBooksStatus: vi.fn(() => Promise.resolve({ connected: false, status: 'disconnected', realm_id: null, connected_at: null })), getQuickBooksConnectUrl: vi.fn() }));
vi.mock('../api/notifications', () => ({
  listNotifications: vi.fn(() => Promise.resolve([])),
  markRead: vi.fn(),
  markAllRead: vi.fn(),
  getPreferences: vi.fn(() => Promise.resolve({ preferences: [] })),
  updatePreferences: vi.fn(),
}));


const floorPages: { key: keyof typeof PAGE_SENTENCES; path: string; element: ReactElement; route?: string }[] = [
  { key: 'orders', path: '/production/orders', element: <AllChannelOrdersPage readOnly={false} /> },
  { key: 'batches', path: '/production/batches', element: <BatchesPage readOnly={false} /> },
  { key: 'batch', path: '/production/batches/u-101', route: '/production/batches/:unitId', element: <BatchPage readOnly={false} /> },
  { key: 'push-out', path: '/production/batches/u-101/push-out', route: '/production/batches/:unitId/push-out', element: <PushOutConfirmPage /> },
  { key: 'held', path: '/production/held', element: <HeldPage readOnly={false} /> },
  { key: 'proposals', path: '/production/proposals', element: <ProposalsPage readOnly={false} /> },
  { key: 'stocked-goods', path: '/production/stocked-goods', element: <StockedGoodsPage readOnly={false} /> },
  { key: 'products', path: '/production/products', element: <ProductsPage /> },
  { key: 'floor', path: '/production/floor', element: <FloorPage /> },
  { key: 'whereabouts', path: '/production/orders/o1/whereabouts', route: '/production/orders/:orderId/whereabouts', element: <WhereaboutsPage readOnly={false} /> },
];

describe('every page opens with its sentence', () => {
  beforeEach(() => {
    resetProductionShell();
    localStorage.clear();
    setSession({ access_token: token(['printer_admin']), token_type: 'bearer', expires_in: 900 });
  });
  afterEach(() => {
    cleanup();
    clearSession();
  });

  for (const page of floorPages) {
    it(`${page.key}: exactly one sentence, under the title, the page's own`, async () => {
      render(
        <MemoryRouter initialEntries={[page.path]}>
          <Routes>
            <Route path={page.route ?? page.path} element={page.element} />
          </Routes>
        </MemoryRouter>,
      );
      await waitFor(() => expect(screen.getAllByTestId('page-sentence')).toHaveLength(1));
      const sentence = screen.getByTestId('page-sentence');
      expect(sentence).toHaveTextContent(pageSentence(page.key));
      const title = document.querySelector('h1');
      expect(title).not.toBeNull();
      expect(title!.compareDocumentPosition(sentence) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  }

  for (const [tab, key] of [['company', 'settings-company'], ['team', 'settings-team'], ['admin', 'settings-admin'], ['floor', 'settings-floor'], ['notifications', 'settings-notifications'], ['integrations', 'settings-integrations'], ['audit-trail', 'settings-audit-trail']] as const) {
    it(`Settings → ${tab}: one sentence under the tab bar`, async () => {
      render(
        <MemoryRouter initialEntries={[`/settings/${tab}`]}>
          <Routes>
            <Route path="/settings" element={<SettingsLayout />}>
              <Route path={tab} element={<div data-testid="tab-body" />} />
            </Route>
          </Routes>
        </MemoryRouter>,
      );
      await screen.findByTestId('tab-body');
      const sentences = screen.getAllByTestId('page-sentence');
      expect(sentences).toHaveLength(1);
      expect(sentences[0]).toHaveTextContent(pageSentence(key));
      // Breadcrumbs is a navigation too; the tab bar is the one that holds the tab links.
      const tabBar = screen.getByRole('link', { name: 'Company' }).closest('nav')!;
      expect(tabBar.compareDocumentPosition(sentences[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  }

  it('every sentence says what the page is for and who uses it, as one line', () => {
    for (const [key, words] of Object.entries(PAGE_SENTENCES)) {
      expect(words.what, key).toMatch(/\.$/);
      if (words.who) expect(words.who, key).toMatch(/\.$|\?"$/);
      expect(pageSentence(key as keyof typeof PAGE_SENTENCES)).toBe(words.who ? `${words.what} ${words.who}` : words.what);
    }
  });

  it("the Guide's lines are the sentences, verbatim (ruling 30 Nov 2026 night), and only the unnamed pages stay provisional", () => {
    expect(pageSentence('orders')).toBe('Every line from every channel, the moment it arrives. For anyone asking what has come in and what it waits on.');
    expect(pageSentence('batches')).toBe('The press schedule: pooled lines grouped by stock into runs of 24. For whoever decides what prints next.');
    expect(pageSentence('batch')).toBe('One batch in full: its lines, what goes with it, its actions, its proposals, its record.');
    expect(pageSentence('push-out')).toBe('The one confirmed decision that sends a batch to the press and to DocketManager.');
    expect(pageSentence('proposals')).toBe('Asking before doing: an action with a reason, applied when a person approves it.');
    expect(pageSentence('held')).toBe('Lines that cannot move yet, grouped by who clears them.');
    expect(pageSentence('stocked-goods')).toBe('The pick list: catalogue items picked from the shelf and shipped, never printed.');
    expect(pageSentence('products')).toBe('The product library and its stock rulings, with who ruled what.');
    expect(pageSentence('floor')).toBe("This device's station: scan each batch ticket when it arrives and when it leaves.");
    expect(pageSentence('settings-company')).toBe("The shop's name, mark and contact details; the reply-to on every invitation.");
    expect(pageSentence('settings-team')).toBe('Invite people and set what they see.');
    expect(pageSentence('settings-admin')).toBe('Members, roles, and the ledger of every admin act.');
    expect(pageSentence('settings-audit-trail')).toBe('Every recorded act on the shop, newest first.');
    expect(GUIDE_PAGES).toHaveLength(13);
    const provisional = Object.entries(PAGE_SENTENCES).filter(([, w]) => w.provisional).map(([k]) => k).sort();
    expect(provisional).toEqual(['portals', 'settings-floor', 'settings-hotel-orders', 'settings-integrations', 'settings-notifications', 'settings-portals', 'settings-stripe', 'whereabouts']);
  });

  it('Floor keeps the ruled lead line beneath the Guide\'s sentence', async () => {
    const floor = floorPages.find((p) => p.key === 'floor')!;
    render(
      <MemoryRouter initialEntries={[floor.path]}>
        <Routes>
          <Route path={floor.route ?? floor.path} element={floor.element} />
        </Routes>
      </MemoryRouter>,
    );
    const lead = await screen.findByTestId('floor-sentence');
    expect(lead).toHaveTextContent('This screen is for the device at a station. Choose the station and your initials once; then scan each batch ticket when it arrives and when it leaves.');
    const sentence = screen.getByTestId('page-sentence');
    expect(sentence.compareDocumentPosition(lead) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
