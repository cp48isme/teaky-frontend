import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BatchesPage from '../BatchesPage';
import type { BatchSummary } from '../../../types/production';
import { serverOpen } from '../../../__tests__/fixtures/batchState';

/** Rev 48 walk (30 Nov 2026), item 4: the featured first card is labelled
 * "Next to push"; every card and row opens the batch on click, and the batch
 * number on every card is a link that opens it for anyone. */

const batch = (over: Partial<BatchSummary>): BatchSummary => ({
  ...serverOpen(over.used ?? 24, over.capacity ?? 24),
  unit_id: 'u-101', batch_number: 101, scan_code: 'K7M2Q9XA', business_entities: ['single_source'], stock: '120#', channel: 'press_run',
  used: 24, capacity: 24, blanks: 0, full: true, orders: 8, lines: 8, channels: ['press_run'], oldest_line_ref: 'W678797', oldest_line_age_seconds: 13 * 86400,
  release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], tags: [], ...over,
});
const batches = [batch({}), batch({ unit_id: 'u-102', batch_number: 102, scan_code: '44RJBPZS', stock: '16 C2S', oldest_line_ref: 'W680797' })];
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => ({ ...(await vi.importActual<typeof import('react-router-dom')>('react-router-dom')), useNavigate: () => mockNavigate }));
vi.mock('../../../api/production', () => ({ listBatches: vi.fn(() => Promise.resolve(batches)), markHalfBatch: vi.fn(), getProductionSettings: vi.fn(() => Promise.resolve({ production_view: 'cards' })) }));
vi.mock('../../../api/releaseUnits', () => ({ listHeldQueue: vi.fn(() => Promise.resolve([])), getHeldCounts: vi.fn(() => Promise.resolve({ orders: 0, lines: 0, batches: 0 })) }));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })) }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({ getMyOrganization: vi.fn(), getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'S', mark: { url: 'x', alt: 'S', source: 'shop_profile' } })) }));

function mount(readOnly = false) {
  return render(
    <MemoryRouter>
      <BatchesPage readOnly={readOnly} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockNavigate.mockClear();
  localStorage.clear();
});

describe('the featured card', () => {
  it('is labelled "Next to push"; the others are not', async () => {
    mount();
    await waitFor(() => expect(screen.getAllByTestId('batch-card').length).toBe(2));
    const [first, second] = screen.getAllByTestId('batch-card');
    expect(within(first!).getByTestId('featured-label')).toHaveTextContent('Next to push');
    expect(within(second!).queryByTestId('featured-label')).toBeNull();
  });
});

describe('opening a batch', () => {
  it('the number on every card is a link to the batch page, for staff', async () => {
    mount();
    await waitFor(() => expect(screen.getAllByTestId('batch-card').length).toBe(2));
    const links = screen.getAllByTestId('batch-number-link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/production/batches/u-101', '/production/batches/u-102']);
    expect(links[0]).toHaveTextContent('101');
  });

  it('and for a read-only reader, whose card otherwise opens nothing', async () => {
    const user = userEvent.setup();
    mount(true);
    await waitFor(() => expect(screen.getAllByTestId('batch-card').length).toBe(2));
    const card = screen.getAllByTestId('batch-card')[0]!;
    expect(card).not.toHaveAttribute('role');
    expect(within(card).getByTestId('batch-number-link')).toHaveAttribute('href', '/production/batches/u-101');
    await user.click(within(card).getByText('120#'));
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('a click anywhere else on the featured card opens the batch for staff (the label included)', async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(screen.getAllByTestId('batch-card').length).toBe(2));
    const first = screen.getAllByTestId('batch-card')[0]!;
    await user.click(within(first).getByTestId('featured-label'));
    expect(mockNavigate).toHaveBeenCalledWith('/production/batches/u-101');
  });
});
