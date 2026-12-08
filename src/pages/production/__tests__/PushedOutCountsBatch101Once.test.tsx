import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchesPage from '../BatchesPage';
import type { BatchSummary } from '../../../types/production';
import { serverOnTheFloor, serverPushedOut, serverRecorded } from '../../../__tests__/fixtures/batchState';

/** W7 with D4 #9 (6 Dec 2026): a batch past push-out by its own path, recorded
 * while sending was off, with no Docket number (batch 101 in the shadow shop)
 * is counted once, as in production, not sent: never as pushed out to
 * DocketManager, and never again as recorded, not sent. */

const batch = (over: Partial<BatchSummary>): BatchSummary =>
  ({
    unit_id: 'u-101', batch_number: 101, scan_code: 'K7M2Q9XA', business_entities: ['single_source'], stock: '120#', channel: 'press_run',
    used: 24, capacity: 24, blanks: 0, full: true, orders: 8, lines: 8, channels: ['press_run'], oldest_line_ref: 'W678797', oldest_line_age_seconds: 86400,
    release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], tags: [], ...over,
  }) as BatchSummary;
const batches = [
  batch({ path: { step: 'in_production', since: null, waiting_on: [] }, recorded_not_sent_at: '2026-12-04T16:00:00Z', ...serverOnTheFloor('Press') } as Partial<BatchSummary>),
  batch({ unit_id: 'u-102', batch_number: 102, scan_code: 'K7M2Q9XB', docket_number: '85999', ...serverPushedOut('85999') }),
  batch({ unit_id: 'u-103', batch_number: 103, scan_code: 'K7M2Q9XC', recorded_not_sent_at: '2026-12-05T16:00:00Z', ...serverRecorded('5 Dec') } as Partial<BatchSummary>),
];
vi.mock('../../../api/production', () => ({ listBatches: vi.fn(() => Promise.resolve(batches)), markHalfBatch: vi.fn(), getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards' })) }));
vi.mock('../../../api/releaseUnits', () => ({ listHeldQueue: vi.fn(() => Promise.resolve([])), getHeldCounts: vi.fn(() => Promise.resolve({ orders: 0, lines: 0, batches: 0 })) }));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })) }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));
vi.mock('../../../lib/roles', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/roles')>();
  return { ...actual, currentUserId: () => 'me', isShadowReader: () => false };
});

describe('Pushed out counts a batch in production with no Docket number once', () => {
  it('is in neither "pushed out to DocketManager" nor "recorded, not sent"', async () => {
    render(
      <MemoryRouter>
        <BatchesPage readOnly={false} />
      </MemoryRouter>,
    );
    const summary = await screen.findByTestId('pushed-out-summary');
    // 102 holds a Docket number; 103 was recorded, not sent, and is not in production.
    expect(summary).toHaveTextContent('1 pushed out · 0 being pushed out · 1 recorded, not sent (sending is off)');
    const recordedRows = screen.getAllByTestId('recorded-not-sent-row');
    expect(recordedRows).toHaveLength(1);
    expect(recordedRows[0]).toHaveTextContent('103');
    expect(recordedRows[0]).not.toHaveTextContent('101');
    // The third count's case (Fable, 8 Dec: row 13): 101, in production with no Docket number, is listed under On the floor in the server's words.
    await userEvent.selectOptions(screen.getByRole('combobox'), 'on_the_floor');
    const [onTheFloor] = screen.getAllByTestId('batch-card');
    expect(within(onTheFloor).getByTestId('batch-number-link')).toHaveTextContent('101');
    expect(within(onTheFloor).getByTestId('batch-card-state')).toHaveTextContent('On the floor at Press.');
  });
});
