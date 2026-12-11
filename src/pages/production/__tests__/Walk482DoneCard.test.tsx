import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchesPage, { markedDoneCardText } from '../BatchesPage';
import type { BatchSummary } from '../../../types/production';
import { serverMarkedDone, serverOpen } from '../../../__tests__/fixtures/batchState';
import { ShopTimezoneForTests } from '../../../contexts/ShopTimezoneContext';

// Shop-local dates (9 Dec 2026): these expectations were written on the test
// runner's clock; the zone is passed so they read exactly as before.
const RUNNER_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;


/** Rev 48.1 walk (30 Nov 2026), item 2: "Next to push" exists only in the
 * Open view; a done batch's card reads "Marked done <date> by <who>" and
 * drops the oldest line. */

const batch = (over: Partial<BatchSummary>): BatchSummary => ({
  ...serverOpen(over.used ?? 24, over.capacity ?? 24),
  unit_id: 'u-101', batch_number: 101, scan_code: 'K7M2Q9XA', business_entities: ['single_source'], stock: '120#', channel: 'press_run',
  used: 24, capacity: 24, blanks: 0, full: true, orders: 8, lines: 8, channels: ['press_run'], oldest_line_ref: 'W678797', oldest_line_age_seconds: 13 * 86400,
  release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], tags: [], ...over,
});
const batches = [
  batch({}),
  batch({ unit_id: 'u-102', batch_number: 102, scan_code: '44RJBPZS', marked_done_at: '2026-11-30T16:20:00Z', marked_done_by_id: 'me', marked_done_by_name: 'Clayton Pummill', ...serverMarkedDone('30 Nov') }),
  batch({ unit_id: 'u-103', batch_number: 103, scan_code: 'Q2Q2Q2Q2', marked_done_at: '2026-11-29T10:00:00Z', marked_done_by_id: 'other', marked_done_by_name: 'Dana', ...serverMarkedDone('29 Nov') }),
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

// Shop-local dates (9 Dec 2026): the card's expectation ("<n> Nov") holds
// for a fixed zone, so one is given; null mounts with no zone, as on first load.
async function mountView(view: string, zone: string | null = 'America/Chicago') {
  const page = (
    <MemoryRouter>
      <BatchesPage readOnly={false} />
    </MemoryRouter>
  );
  render(zone ? <ShopTimezoneForTests zone={zone}>{page}</ShopTimezoneForTests> : page);
  await screen.findAllByTestId('batch-card');
  if (view !== 'working') await userEvent.selectOptions(screen.getByDisplayValue('Working set'), view);
  await waitFor(() => expect(screen.getAllByTestId('batch-card').length).toBeGreaterThan(0));
}

describe('"Next to push" (rev 48.1 walk, item 2)', () => {
  it('labels the first card in the Open view', async () => {
    await mountView('open');
    const [first] = screen.getAllByTestId('batch-card');
    expect(within(first).getByTestId('featured-label')).toHaveTextContent('Next to push');
  });

  it('is absent in the Done view and in Pushed out', async () => {
    await mountView('done');
    expect(screen.queryByTestId('featured-label')).toBeNull();
    expect(screen.getAllByTestId('batch-card').length).toBe(2);
  });
});

describe("a done batch's card", () => {
  it('reads "Marked done <date> by you" for one\'s own mark and drops the oldest line', async () => {
    await mountView('done');
    const cards = screen.getAllByTestId('batch-card');
    const mine = cards.find((c) => within(c).getByTestId('batch-number-link').textContent === '102')!;
    expect(within(mine).getByTestId('marked-done-card')).toHaveTextContent(/^Marked done \d{1,2} Nov by you$/);
    expect(within(mine).queryByText('Oldest line')).toBeNull();
    expect(within(mine).queryByText(/W678797/)).toBeNull();
  });

  it('with no zone known, the card says who but no day, never the browser\'s', async () => {
    await mountView('done', null);
    const cards = screen.getAllByTestId('batch-card');
    const mine = cards.find((c) => within(c).getByTestId('batch-number-link').textContent === '102')!;
    const card = within(mine).getByTestId('marked-done-card');
    expect(card.textContent).toBe('Marked done by you');
    expect(card.textContent).not.toMatch(/Nov|Dec|\d/);
  });

  it("names a colleague by the backend's name, and says 'a colleague' without one", () => {
    expect(markedDoneCardText({ marked_done_at: '2026-11-29T10:00:00Z', marked_done_by_id: 'other', marked_done_by_name: 'Dana' }, 'me', RUNNER_ZONE)).toMatch(/^Marked done \d{1,2} Nov by Dana$/);
    expect(markedDoneCardText({ marked_done_at: '2026-11-29T10:00:00Z', marked_done_by_id: 'other', marked_done_by_name: null }, 'me', RUNNER_ZONE)).toMatch(/by a colleague$/);
    expect(markedDoneCardText({ marked_done_at: null, marked_done_by_id: null, marked_done_by_name: null }, 'me', RUNNER_ZONE)).toBe('');
  });

  it('keeps the oldest line on an open card', async () => {
    await mountView('open');
    const [first] = screen.getAllByTestId('batch-card');
    expect(within(first).getByText('Oldest line')).toBeInTheDocument();
    expect(within(first).queryByTestId('marked-done-card')).toBeNull();
  });
});
