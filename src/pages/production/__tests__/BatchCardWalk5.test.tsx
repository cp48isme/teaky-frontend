import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchesPage from '../BatchesPage';
import type { BatchSummary } from '../../../types/production';
import { serverCancelled, serverOpen, serverRecorded } from '../../../__tests__/fixtures/batchState';
import { billsToNames, takesLines } from '../../../lib/batchState';

/** Walk 5 (8 Dec 2026, Fable): "Bills to" prints each entity's own stored
 * name from the server, never its code; the empty-position bar, the fill
 * advice and the "stay empty" sentence show only while the server lists the
 * batch under "open" and Push alone did not make it (the placer never draws
 * into a Push-alone batch, backend #455). */

const EMPTY_SENTENCE = 'No waiting order of this stock fits the empty positions; they stay empty unless one arrives.';
const FILL_ADVICE = /^Fill advice/;
const candidate = { order_ref: 'W690001', channel: 'taylor', stock: '120#', slots: 2, age_seconds: 3600, line_item_ids: ['w1'] };

const batch = (over: Partial<BatchSummary>): BatchSummary => ({
  ...serverOpen(20, 24),
  unit_id: 'u-201', batch_number: 201, scan_code: 'K7M2Q9XA', stock: '120#', channel: 'press_run',
  business_entities: ['printing_solutions', 'single_source'],
  business_entity_refs: [
    { id: 'e-ps', code: 'printing_solutions', name: 'Printing Solutions' },
    { id: 'e-ss', code: 'single_source', name: 'Single Source RGI' },
  ],
  used: 20, capacity: 24, blanks: 4, full: false, orders: 5, lines: 5, channels: ['press_run'], oldest_line_ref: 'W678797', oldest_line_age_seconds: 86400,
  release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], tags: [], ...over,
});

const withAdvice = { fill_candidates: [candidate], fillable_slots: 2 };
const listed = [
  batch({}),
  batch({ unit_id: 'u-202', batch_number: 202, cancelled: true, ...serverCancelled() }),
  batch({ unit_id: 'u-203', batch_number: 203, ...serverRecorded() }),
  batch({ unit_id: 'u-204', batch_number: 204, ...withAdvice }),
  batch({ unit_id: 'u-205', batch_number: 205, cancelled: true, ...serverCancelled(), ...withAdvice }),
  batch({ unit_id: 'u-206', batch_number: 206, ...serverRecorded(), ...withAdvice }),
  batch({ unit_id: 'u-207', batch_number: 207, pushed_alone: true, pushed_alone_at: '2026-12-08T10:00:00Z' }),
  batch({ unit_id: 'u-208', batch_number: 208, pushed_alone: true, pushed_alone_at: '2026-12-08T10:00:00Z', ...withAdvice }),
];

vi.mock('../../../api/production', () => ({
  listBatches: vi.fn(() => Promise.resolve(listed)),
  markHalfBatch: vi.fn(),
  placeWaitingLines: vi.fn(),
  getProductionSettings: () => Promise.resolve({ split_when_unplaceable: true, gang_whole_orders: true, hold_age_days: 3, shop_name: 'S', timezone: 'UTC', production_view: 'cards' }),
}));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

async function cardsOnAll(): Promise<Record<string, HTMLElement>> {
  localStorage.clear();
  render(
    <MemoryRouter>
      <BatchesPage />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.getAllByTestId('batch-card').length).toBeGreaterThan(0));
  await userEvent.selectOptions(screen.getByDisplayValue('Working set'), 'all');
  await waitFor(() => expect(screen.getAllByTestId('batch-card').length).toBe(listed.length));
  const byNumber: Record<string, HTMLElement> = {};
  for (const card of screen.getAllByTestId('batch-card')) {
    byNumber[within(card).getByTestId('batch-number-link').textContent ?? ''] = card;
  }
  return byNumber;
}

describe('the batch card (walk 5)', () => {
  it('"Bills to" prints each entity\'s own stored name, two entities on one batch, never a code', async () => {
    const cards = await cardsOnAll();
    const entity = within(cards['201']!).getByTestId('entity');
    expect(entity).toHaveTextContent('Printing Solutions, Single Source RGI');
    expect(entity.textContent).not.toMatch(/single_source|printing_solutions/);
  });

  it('an open batch shows the empty-position bar and its sentence exactly as before', async () => {
    const cards = await cardsOnAll();
    const open = cards['201']!;
    expect(within(open).getByTestId('slot-strip')).toHaveAttribute('aria-label', '24 positions: 20 filled, 0 fillable, 4 empty');
    expect(within(open).getByText(EMPTY_SENTENCE)).toBeInTheDocument();
  });

  it('a cancelled batch and a recorded batch show neither the bar nor the sentence', async () => {
    const cards = await cardsOnAll();
    for (const number of ['202', '203']) {
      expect(within(cards[number]!).queryByTestId('slot-strip')).toBeNull();
      expect(within(cards[number]!).queryByText(EMPTY_SENTENCE)).toBeNull();
    }
  });

  it('fill advice shows on an open batch that has candidates, and not on a cancelled or recorded one that has them', async () => {
    const cards = await cardsOnAll();
    expect(within(cards['204']!).getByText(FILL_ADVICE)).toBeInTheDocument();
    expect(within(cards['204']!).getByText('W690001')).toBeInTheDocument();
    for (const number of ['205', '206']) {
      expect(within(cards[number]!).queryByText(FILL_ADVICE)).toBeNull();
      expect(within(cards[number]!).queryByText('W690001')).toBeNull();
      expect(within(cards[number]!).queryByTestId('slot-strip')).toBeNull();
    }
  });

  it('an open Push-alone batch shows none of the three: no bar, no "stay empty" sentence, no fill advice', async () => {
    const cards = await cardsOnAll();
    for (const number of ['207', '208']) {
      expect(within(cards[number]!).queryByTestId('slot-strip')).toBeNull();
      expect(within(cards[number]!).queryByText(EMPTY_SENTENCE)).toBeNull();
      expect(within(cards[number]!).queryByText(FILL_ADVICE)).toBeNull();
      expect(within(cards[number]!).queryByText('W690001')).toBeNull();
    }
  });
});

describe('takesLines', () => {
  it('is the server\'s "open" listing, and false for a Push-alone batch', () => {
    expect(takesLines(batch({}))).toBe(true);
    expect(takesLines(batch({ pushed_alone: true }))).toBe(false);
    expect(takesLines(batch({ ...serverCancelled() }))).toBe(false);
    expect(takesLines(batch({ ...serverRecorded() }))).toBe(false);
  });
});

describe('billsToNames', () => {
  it('reads the names the server carries; an older backend without them keeps its codes', () => {
    expect(billsToNames(batch({}))).toEqual(['Printing Solutions', 'Single Source RGI']);
    expect(billsToNames({ business_entities: ['single_source'] })).toEqual(['single_source']);
    expect(billsToNames({})).toEqual([]);
  });
});
