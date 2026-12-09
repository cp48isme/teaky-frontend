import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSession, setSession } from '../api/client';
import { resetProductionShell } from '../hooks/useProductionShell';
import type { BatchPage as BatchPageFacts, ReadOnlyBatchPage } from '../types/batchPage';
import type { BatchSummary, PushOutPreview, SpecLibraryRow, StockedGoodsUnit } from '../types/production';
import { serverHeld, serverOpen, serverPushedOut } from './fixtures/batchState';
import type { HeldQueueEntry } from '../types/releaseUnit';
import type { OrderWhereabouts } from '../types/whereabouts';
import BatchesPage from '../pages/production/BatchesPage';
import BatchPage from '../pages/production/BatchPage';
import HeldPage from '../pages/production/HeldPage';
import FloorPage from '../pages/production/FloorPage';

/** (harness copied from PageSentences.test.tsx) Every page opens with its sentence (rev 49 dispatch, 30 Nov 2026, item 3):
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
  ...serverOpen(8, 24),
  unit_id: 'u-101', batch_number: 101, scan_code: 'TK-101', business_entities: ['SSUS'], tags: ['rush'], stock: 'BC 120#', channel: 'press_run', used: 8, capacity: 24, blanks: 16, half: false, full: false, orders: 3, lines: 8,
  channels: ['taylor'], oldest_line_ref: 'W7001', oldest_line_age_seconds: 2 * 86400, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null,
  fill_candidates: [{ order_ref: 'W7009', channel: 'taylor', stock: 'BC 120#', slots: 2, age_seconds: 3600, line_item_ids: ['l9'] }], fillable_slots: 2, line_item_ids: ['l1', 'l2'],
} as unknown as BatchSummary;
const pushedOut: BatchSummary = { ...batch, unit_id: 'u-102', batch_number: 102, blanks: 3, used: 21, docket_number: '18502', release_state: 'released', released_at: '2026-11-29T10:00:00Z', fill_candidates: [], fillable_slots: 0, ...serverPushedOut('18502') } as unknown as BatchSummary;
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
  getReadOnlyBatchPage: vi.fn(),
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
  getHeldCounts: vi.fn(() => Promise.resolve({ orders: 1, lines: 1, batches: 1 })),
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



import { getBatchPage, getReadOnlyBatchPage, getStationView, listBatches } from '../api/production';
import { clearUnitHold, listHeldQueue } from '../api/releaseUnits';
import type { OpenHold, StationView } from '../types/production';
import type { ReactElement } from 'react';

/** Floor walk 4 Dec 2026 (F2/F3/F5): a held batch reads as held on each of
 * the four screens — the batch page, Batches, the floor and Held — with the
 * reason in words, who, when, the step, the next step and, for an admin, the
 * Release action; a read-only reader is told who can release it. */

const personHold: OpenHold = { hold_id: 'h-1', reason: 'person_hold', why: 'Something', opened_by: 'Cp', opened_at: '2026-12-03T16:49:23Z', step: 'step 2 Press', line_item_id: null, order_id: null, order_ref: null };
const artHold: OpenHold = { hold_id: 'h-2', reason: 'art_missing', why: 'art_missing', opened_by: null, opened_at: '2026-12-03T10:00:00Z', step: null, line_item_id: 'l1', order_id: 'o1', order_ref: 'W7001' };
const heldBatch = { ...batch, holds: [personHold, artHold], ...serverHeld('Held: held by a person (Something).'), path: { step: 'batched', since: '2026-12-02T10:00:00Z', waiting_on: [{ what: 'hold person_hold', since: '2026-12-03T16:49:23Z', on_whom: 'a person' }, { what: 'a push-out', since: null, on_whom: 'a person' }] } } as unknown as BatchSummary;
const heldFacts = { ...facts, summary: heldBatch, audit: [
  { id: 'a2', timestamp: '2026-12-03T16:49:23Z', action: 'release_unit_held_from_station', user_id: 'u-cp', user_name: 'Clayton', details: { hold_id: 'h-1', position: 2, step: 'Press', scanned_by: 'Cp', station: 'Prepress', note: 'Something' } },
] } as unknown as BatchPageFacts;

const heldReadOnly: ReadOnlyBatchPage = {
  summary: {
    unit_id: 'u-101', batch_number: 101, scan_code: 'TK-101', stock: 'BC 120#', used: 8, capacity: 24, half: false, blanks: 16, orders: 3, lines: 8,
    oldest_line_ref: 'W7001', oldest_line_age_seconds: 2 * 86400, business_entities: ['SSUS'], tags: ['rush'], state_words: 'Held: held by a person.', needs_attention: true,
    path: null, empty: false, cancelled: false, marked_done_at: null, holds: [{ words: 'held by a person' }],
  },
  changes_refused: null,
  push_refused: null,
  lines: [{ product: 'BC standard', quantity: 2, pack_size: 250, order_ref: 'W7001', held: true, hold_reasons: ['no art file yet'] }],
};

function renderAt(path: string, route: string, element: ReactElement) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route} element={element} />
      </Routes>
    </MemoryRouter>,
  );
}

function expectHeldInWords(root: HTMLElement) {
  expect(within(root).getByTestId('held-badge')).toHaveTextContent('Held');
  const reasons = within(root).getAllByTestId('held-reason');
  expect(reasons[0]).toHaveTextContent('“Something”');
  expect(reasons[0]).toHaveTextContent('held by Cp');
  expect(reasons[0]).toHaveTextContent('at step 2 Press');
  expect(root.textContent).not.toMatch(/person_hold|art_missing/);
}

describe('a held batch reads as held on every screen', () => {
  beforeEach(() => {
    resetProductionShell();
    localStorage.clear();
    setSession({ access_token: token(['printer_admin']), token_type: 'bearer', expires_in: 900 });
    vi.mocked(clearUnitHold).mockReset();
    vi.mocked(clearUnitHold).mockResolvedValue({} as never);
  });
  afterEach(() => {
    cleanup();
    clearSession();
  });

  it('the batch page: badge, reason, who, when, step, the next step and Release; State says held; the path lists every wait in words', async () => {
    vi.mocked(getBatchPage).mockResolvedValue(heldFacts);
    renderAt('/production/batches/u-101', '/production/batches/:unitId', <BatchPage readOnly={false} />);
    const notice = await screen.findByTestId('held-notice');
    expectHeldInWords(notice);
    expect(within(notice).getByTestId('held-next-step')).toHaveTextContent('Fix the problem, then Release with a short note.');
    expect(within(notice).getAllByTestId('held-fix')[0]).toHaveTextContent("Add or pick the art in the order's files.");
    expect(screen.getByTestId('batch-state')).toHaveTextContent('held');
    expect(screen.getByTestId('batch-path-waiting')).toHaveTextContent('waits on held: Held by a person');
    expect(screen.getByTestId('batch-path-waiting')).toHaveTextContent('a push-out');
    expect(screen.getByTestId('batch-path-waiting')).not.toHaveTextContent('more');
    expect(screen.getAllByTestId('audit-entry')[0]).toHaveTextContent('Held at step 2 Press by Cp (Prepress): “Something” · by Clayton');

    const release = within(notice).getByTestId('held-release');
    expect(release).toBeDisabled();
    await userEvent.type(within(notice).getByLabelText('Release note for Batch 101'), 'new plate made');
    await userEvent.click(release);
    await waitFor(() => expect(clearUnitHold).toHaveBeenCalledWith('u-101', 'h-1', { evidence_kind: 'in_person', evidence_note: 'new plate made' }));
    expect(clearUnitHold).toHaveBeenCalledTimes(1);
  });

  it('the batch page for a read-only reader: who can release it, no Release button', async () => {
    // 8 Dec 2026 (Clayton; Fable): read-only reads its own route — the batch's
    // own hold as reason words with who can release it; no why, no who, no fix link.
    vi.mocked(getReadOnlyBatchPage).mockResolvedValue(heldReadOnly);
    vi.mocked(getBatchPage).mockClear();
    renderAt('/production/batches/u-101', '/production/batches/:unitId', <BatchPage readOnly />);
    const notice = await screen.findByTestId('batch-held');
    expect(within(notice).getByTestId('read-only-held')).toHaveTextContent('Held: held by a person');
    expect(within(notice).getByTestId('held-next-step')).toHaveTextContent('Ask a shop admin to release it.');
    expect(within(notice).queryByTestId('held-release')).toBeNull();
    expect(getBatchPage).not.toHaveBeenCalled();
    const page = screen.getByTestId('read-only-batch');
    expect(page.textContent).not.toContain('Something'); // the hold's why
    expect(page.textContent).not.toContain('Cp'); // who held it
    expect(page.textContent).not.toContain('Open it →');
    expect(screen.queryByTestId('held-notice')).toBeNull();
    expect(screen.queryByTestId('held-fix')).toBeNull();
  });

  it('Batches: a Held filter with its count, and the held card says why and offers Release', async () => {
    vi.mocked(listBatches).mockResolvedValue([heldBatch, pushedOut]);
    renderAt('/production/batches', '/production/batches', <BatchesPage readOnly={false} />);
    const count = await screen.findByTestId('held-count');
    expect(count).toHaveTextContent('1 batch held');
    await userEvent.click(count);
    const notice = await screen.findByTestId('held-notice');
    expectHeldInWords(notice);
    expect(within(notice).getByTestId('held-release')).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveValue('held');
  });

  it('Batches: the held chip toggles off on a second tap (item 5, 7 Dec 2026)', async () => {
    vi.mocked(listBatches).mockResolvedValue([heldBatch, pushedOut]);
    renderAt('/production/batches', '/production/batches', <BatchesPage readOnly={false} />);
    const count = await screen.findByTestId('held-count');
    await userEvent.click(count);
    expect(screen.getByRole('combobox')).toHaveValue('held');
    expect(count).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(count);
    expect(screen.getByRole('combobox')).toHaveValue('working');
    expect(count).toHaveAttribute('aria-pressed', 'false');
  });

  it('Batches: a typed search the Show filter hides says so once, with no "No results" beside it (Fable on fe #189)', async () => {
    vi.mocked(listBatches).mockResolvedValue([heldBatch, pushedOut]);
    renderAt('/production/batches', '/production/batches', <BatchesPage readOnly={false} />);
    await screen.findByTestId('held-count');
    await userEvent.selectOptions(screen.getByRole('combobox'), 'open');
    await userEvent.type(screen.getByTestId('production-search'), String(pushedOut.batch_number));
    expect(await screen.findByTestId('hidden-by-filter')).toHaveTextContent('1 batch matches but is hidden by the Open filter.');
    expect(screen.queryByText(/No results for/)).toBeNull();
  });

  it('Batches: a search that finds a batch the Show filter hides says so, and Show them clears it (item 5)', async () => {
    vi.mocked(listBatches).mockResolvedValue([heldBatch, pushedOut]);
    renderAt('/production/batches', '/production/batches', <BatchesPage readOnly={false} />);
    await screen.findByTestId('held-count');
    await userEvent.selectOptions(screen.getByRole('combobox'), 'open');
    await userEvent.type(screen.getByTestId('batch-number-filter'), '102');
    expect(await screen.findByTestId('hidden-by-filter')).toHaveTextContent('1 batch matches but is hidden by the Open filter.');
    await userEvent.click(screen.getByTestId('hidden-by-filter-clear'));
    expect(screen.getByRole('combobox')).toHaveValue('all');
    expect(screen.queryByTestId('hidden-by-filter')).toBeNull();
  });

  it('the floor: the station card says who, when, the step and the next step', async () => {
    localStorage.setItem('teaky.floor.station', 'Prepress');
    localStorage.setItem('teaky.floor.person', 'CP');
    const view = { unit_id: 'u-101', batch_number: 101, stock: 'BC 120#', docket_number: null, steps: [], expected: null, expected_scan: null, held: true,
      batch_holds: [{ hold_id: 'h-1', reason: 'person_hold', why: 'Something', detail: "held at step 2 'Press' by Cp at Prepress: Something", opened_by: 'Cp', opened_at: '2026-12-03T16:49:23Z', step: 'step 2 Press' }], line_holds: [] } as unknown as StationView;
    vi.mocked(getStationView).mockResolvedValue(view);
    renderAt('/production/floor', '/production/floor', <FloorPage />);
    await userEvent.type(await screen.findByLabelText('Scan the batch ticket'), 'u-101{enter}');
    expect(await screen.findByTestId('station-held-reason')).toHaveTextContent('Something');
    expect(screen.getByTestId('station-held-when')).toHaveTextContent('held by Cp');
    expect(screen.getByTestId('station-held-when')).toHaveTextContent('at step 2 Press');
    expect(screen.getByTestId('station-held-next')).toHaveTextContent('Fix the problem, then Release with a short note.');
    expect(screen.getByTestId('station-release')).toBeInTheDocument();
  });

  it("Held: a person's hold says what, who, the step, the next step, and Release is right there", async () => {
    vi.mocked(listHeldQueue).mockResolvedValue([{ ...heldEntry, unit_id: 'u-101', open_holds: [{ hold_id: 'h-1', reason: 'person_hold', detail: "held at step 2 'Press' by Cp at Prepress: Something", line_item_id: null, case_key: 'station:u-101:2', prior_decision: null, opened_at: '2026-12-03T16:49:23Z' }] } as unknown as HeldQueueEntry]);
    renderAt('/production/held', '/production/held', <HeldPage readOnly={false} />);
    const notice = await screen.findByTestId('held-person-notice');
    expect(within(notice).getByTestId('held-badge')).toHaveTextContent('Held');
    expect(within(notice).getByTestId('held-reason')).toHaveTextContent('“Something”');
    expect(within(notice).getByTestId('held-reason')).toHaveTextContent('held by Cp at Prepress');
    expect(within(notice).getByTestId('held-reason')).toHaveTextContent('at step 2 Press');
    expect(within(notice).getByTestId('held-next-step')).toHaveTextContent('Fix the problem, then Release with a short note.');
    expect(within(notice).getByTestId('held-release')).toBeInTheDocument();
  });
});

describe('Batches: sort and filter by batch number (F7)', () => {
  beforeEach(() => {
    resetProductionShell();
    localStorage.clear();
    setSession({ access_token: token(['printer_admin']), token_type: 'bearer', expires_in: 900 });
  });
  afterEach(() => {
    cleanup();
    clearSession();
  });

  const older = { ...batch, unit_id: 'u-7', batch_number: 7, oldest_line_age_seconds: 2 * 86400 } as unknown as BatchSummary;
  const newer = { ...batch, unit_id: 'u-120', batch_number: 120, oldest_line_age_seconds: 3600 } as unknown as BatchSummary;
  const middle = { ...batch, unit_id: 'u-15', batch_number: 15, oldest_line_age_seconds: 9 * 86400 } as unknown as BatchSummary;

  async function numbersShown(): Promise<string[]> {
    const links = await screen.findAllByTestId('batch-number-link');
    return links.map((l) => l.textContent ?? '');
  }

  it('oldest first by default; one tap sorts by number; the box keeps the numbers that start with it', async () => {
    vi.mocked(listBatches).mockResolvedValue([newer, older, middle]);
    renderAt('/production/batches', '/production/batches', <BatchesPage readOnly={false} />);
    expect(await numbersShown()).toEqual(['15', '7', '120']);
    await userEvent.click(screen.getByRole('button', { name: 'Batch number' }));
    expect(screen.getByRole('button', { name: 'Batch number' })).toHaveAttribute('aria-pressed', 'true');
    expect(await numbersShown()).toEqual(['7', '15', '120']);
    vi.mocked(listBatches).mockResolvedValue([newer, older, middle]);
    await userEvent.click(screen.getByRole('button', { name: 'Oldest first' }));
    await userEvent.type(screen.getByLabelText('Batch number'), '1');
    expect(await numbersShown()).toEqual(['15', '120']);
  });
});
