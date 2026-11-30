import { cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, setSession } from '../api/client';
import { PLAIN_WORD_RULES, forbiddenWordsIn } from '../lib/plainWords';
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
import ProductionSettingsPage from '../pages/production/ProductionSettingsPage';
import AdminPage from '../pages/settings/AdminPage';
import TeamPage from '../pages/settings/TeamPage';
import CompanyProfilePage from '../pages/settings/CompanyProfilePage';
import AuditTrailPage from '../pages/settings/AuditTrailPage';
import IntegrationsPage from '../pages/settings/IntegrationsPage';
import NotificationsPage from '../pages/settings/NotificationsPage';

/** Plain words, by rule (rev 49 dispatch, 30 Nov 2026, item 2): every floor
 * and settings page is rendered with representative data and the rendered
 * text — body text, aria-labels, titles, placeholders — must carry none of
 * the forbidden words in `src/lib/plainWords.ts`. */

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

function renderedText(): string {
  const attrs = Array.from(document.body.querySelectorAll('[aria-label], [title], [placeholder]')).flatMap((el) => [el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('placeholder')]);
  return [document.body.textContent ?? '', ...attrs.filter((a): a is string => Boolean(a))].join('\n');
}

async function settled(): Promise<void> {
  // Every page reads its data on mount; the network is mocked, so two turns of the queue settle it.
  await waitFor(() => expect(document.body.textContent).not.toContain('Reading'));
  await new Promise((r) => setTimeout(r, 20));
}

const pages: { name: string; path: string; element: ReactElement; route?: string }[] = [
  { name: 'All Channel Orders', path: '/production/orders', element: <AllChannelOrdersPage readOnly={false} /> },
  { name: 'Batches (cards)', path: '/production/batches', element: <BatchesPage readOnly={false} /> },
  { name: 'Batches (list)', path: '/production/batches?view=list', element: <BatchesPage readOnly={false} /> },
  { name: 'A batch', path: '/production/batches/u-101', route: '/production/batches/:unitId', element: <BatchPage readOnly={false} /> },
  { name: 'Push out — confirm', path: '/production/batches/u-101/push-out', route: '/production/batches/:unitId/push-out', element: <PushOutConfirmPage /> },
  { name: 'Held', path: '/production/held', element: <HeldPage readOnly={false} /> },
  { name: 'Proposals', path: '/production/proposals', element: <ProposalsPage readOnly={false} /> },
  { name: 'Stocked goods', path: '/production/stocked-goods', element: <StockedGoodsPage readOnly={false} /> },
  { name: 'Products', path: '/production/products', element: <ProductsPage /> },
  { name: 'Floor', path: '/production/floor', element: <FloorPage /> },
  { name: 'Where did this order go', path: '/production/orders/o1/whereabouts', route: '/production/orders/:orderId/whereabouts', element: <WhereaboutsPage readOnly={false} /> },
  { name: 'Floor config', path: '/settings/floor', element: <ProductionSettingsPage /> },
  { name: 'Settings — Admin', path: '/settings/admin', element: <AdminPage /> },
  { name: 'Settings — Team', path: '/settings/team', element: <TeamPage /> },
  { name: 'Settings — Company', path: '/settings/company', element: <CompanyProfilePage /> },
  { name: 'Settings — Audit trail', path: '/settings/audit', element: <AuditTrailPage /> },
  { name: 'Settings — Integrations', path: '/settings/integrations', element: <IntegrationsPage /> },
  { name: 'Settings — Notifications', path: '/settings/notifications', element: <NotificationsPage /> },
];

describe('plain words on every floor and settings page', () => {
  beforeEach(() => {
    resetProductionShell();
    localStorage.clear();
    setSession({ access_token: token(['printer_admin']), token_type: 'bearer', expires_in: 900 });
  });
  afterEach(() => {
    cleanup();
    clearSession();
  });

  for (const page of pages) {
    it(`${page.name} shows none of the ${PLAIN_WORD_RULES.length} forbidden words`, async () => {
      render(
        <MemoryRouter initialEntries={[page.path]}>
          <Routes>
            <Route path={page.route ?? page.path.split('?')[0]} element={page.element} />
          </Routes>
        </MemoryRouter>,
      );
      await settled();
      expect(screen.queryByText('Insufficient permissions')).toBeNull();
      const findings = forbiddenWordsIn(renderedText());
      expect(findings.map((f) => `${f.found} → ${f.rule.replacement}`)).toEqual([]);
    });
  }
});
