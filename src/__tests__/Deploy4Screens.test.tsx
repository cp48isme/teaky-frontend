import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchesPage from '../pages/production/BatchesPage';
import { lastPullTileNote, lastPullTileValue } from '../pages/production/AllChannelOrdersPage';
import { pushable } from '../pages/production/BatchPage';
import { todayCounts } from '../components/dashboard/TodayOnTheFloor';
import { holdBlocksPushOut } from '../lib/holds';
import type { BatchSummary, OpenHold, TaylorPull } from '../types/production';
import { serverHeld, serverOpen } from './fixtures/batchState';

// Shop-local dates (9 Dec 2026): these expectations were written on the test
// runner's clock; the zone is passed so they read exactly as before.
const RUNNER_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;


/** Deploy 4 (7 Dec 2026), from Fable's re-walk of the Deploy 3 heads:
 * zj3d the All Channel Orders tile says what the header says; y9p5 Push out is
 * not offered on a batch the server refuses as held; onlk "Today on the floor"
 * counts open batches by the Batches page's own pushed-out rule. */

const hold = (over: Partial<OpenHold>): OpenHold =>
  ({ hold_id: 'h1', reason: 'person_hold', why: 'plate scratched', opened_by: 'Cp', opened_at: '2026-12-06T16:00:00Z', step: null, line_item_id: null, order_id: null, order_ref: null, ...over }) as OpenHold;

const batch = (over: Partial<BatchSummary>): BatchSummary =>
  ({
    unit_id: 'u-101', batch_number: 101, scan_code: 'K7M2Q9XA', business_entities: ['single_source'], stock: '120#', channel: 'press_run',
    used: 24, capacity: 24, blanks: 0, full: true, orders: 8, lines: 8, channels: ['press_run'], oldest_line_ref: 'W678797', oldest_line_age_seconds: 86400,
    release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], tags: [], holds: [], ...over,
  }) as BatchSummary;

const pull = (over: Partial<TaylorPull>): TaylorPull =>
  ({ id: 'p1', status: 'ok', trigger: 'manual', since_day: '2026-11-06', started_at: '2026-12-06T23:30:00Z', finished_at: '2026-12-06T23:31:00Z', orders_seen: 25, ...over }) as TaylorPull;

describe('zj3d: the tile says what the header says', () => {
  it('never claims "minutes" or the old weekly pull', () => {
    for (const p of [undefined, null, pull({})]) {
      expect(lastPullTileValue(p, RUNNER_ZONE)).not.toMatch(/minutes/);
      expect(lastPullTileNote(p)).not.toMatch(/weekly pull|3\.5 days/);
    }
  });
  it('shows the last pull that brought orders back, and how portal orders arrive', () => {
    expect(lastPullTileValue(null, RUNNER_ZONE)).toBe('none yet');
    expect(lastPullTileNote(null)).toBe('portal orders arrive as placed');
    expect(lastPullTileNote(pull({ orders_seen: 25 }))).toBe('25 orders · portal orders arrive as placed');
    expect(lastPullTileNote(pull({ orders_seen: 1 }))).toBe('1 order · portal orders arrive as placed');
    expect(lastPullTileValue(pull({}), RUNNER_ZONE)).not.toBe('—');
  });
  it('claims nothing about pulls when they could not be read', () => {
    expect(lastPullTileValue(undefined, RUNNER_ZONE)).toBe('—');
    expect(lastPullTileNote(undefined)).toBe('pulls could not be read');
  });
});

describe("y9p5: Push out follows the server's held rule", () => {
  it('a hold on the batch itself, any reason, blocks it', () => {
    expect(holdBlocksPushOut(batch({ holds: [hold({ reason: 'person_hold' })] }))).toBe(true);
    expect(holdBlocksPushOut(batch({ holds: [hold({ reason: 'stock_mixed' })] }))).toBe(true);
  });
  it("a person's hold on a line blocks it; another line hold does not", () => {
    expect(holdBlocksPushOut(batch({ holds: [hold({ reason: 'person_hold', line_item_id: 'l1' })] }))).toBe(true);
    expect(holdBlocksPushOut(batch({ holds: [hold({ reason: 'art_missing', line_item_id: 'l1' })] }))).toBe(false);
    expect(holdBlocksPushOut(batch({ holds: [] }))).toBe(false);
  });
  it("the Docket setup hold never blocks it: the push-out clears it, as the server does", () => {
    expect(holdBlocksPushOut(batch({ holds: [hold({ reason: 'needs_config' })] }))).toBe(false);
  });
  it('the batch page offers no Push out on a held batch, and still does on a clear one', () => {
    expect(pushable(batch({ holds: [hold({})] }))).toBe(false);
    expect(pushable(batch({}))).toBe(true);
  });
});

describe('onlk: Today on the floor counts Open by the Batches rule', () => {
  it('a batch in production with no Docket number is not Open and not ready to push', () => {
    const inProduction = batch({ path: { step: 'in_production', since: null, waiting_on: [] } } as Partial<BatchSummary>);
    const fresh = batch({ unit_id: 'u-102', batch_number: 102 });
    const counts = todayCounts([inProduction, fresh], [], new Date('2026-12-07T12:00:00Z'));
    expect(counts.open).toBe(1);
    expect(counts.readyToPush).toBe(1);
  });
});

const heldBatches = [batch({ holds: [hold({})], ...serverHeld('Held: held by a person (plate scratched).') }), batch({ unit_id: 'u-102', batch_number: 102, scan_code: 'K7M2Q9XB', ...serverOpen(24, 24) })];
vi.mock('../api/production', () => ({ listBatches: vi.fn(() => Promise.resolve(heldBatches)), markHalfBatch: vi.fn(), getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards' })) }));
vi.mock('../api/releaseUnits', () => ({ listHeldQueue: vi.fn(() => Promise.resolve([])), getHeldCounts: vi.fn(() => Promise.resolve({ orders: 1, lines: 0, batches: 1 })) }));
vi.mock('../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })) }));
vi.mock('../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));
vi.mock('../lib/roles', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/roles')>();

  return { ...actual, currentUserId: () => 'me', isShadowReader: () => false };
});

describe('y9p5 on the Batches page', () => {
  it('the held batch shows no Push out; the clear one does', async () => {
    render(
      <MemoryRouter>
        <BatchesPage readOnly={false} />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('button', { name: 'Push out 102 →' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Push out 101 →' })).toBeNull();
  });
});
