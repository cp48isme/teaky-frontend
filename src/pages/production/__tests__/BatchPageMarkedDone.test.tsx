import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchPage, { markedDoneLine } from '../BatchPage';
import type { BatchPage as BatchPageFacts } from '../../../types/batchPage';
import { ShopTimezoneForTests } from '../../../contexts/ShopTimezoneContext';

/** Walk 30 Nov 2026, item 5: a batch that is marked done says so in the
 * Actions box, where the buttons were, on every visit — from the batch's own
 * facts, not only from the click that did it. */

const doneAt = new Date();
doneAt.setHours(9, 23, 0, 0);

function factsMarkedDoneBy(by: string): BatchPageFacts {
  return {
    summary: {
      unit_id: 'u-7', batch_number: 7, scan_code: 'TK-7', business_entities: ['SSUS'], tags: [], stock: '80#', channel: 'press_run', used: 4, capacity: 24, blanks: 20, half: false, full: false, orders: 1, lines: 1,
      channels: ['taylor'], oldest_line_ref: 'W1', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: doneAt.toISOString(), marked_done_by_id: by,
      fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'],
    },
    lines: [{ line_item_id: 'l1', order_id: 'o1', order_ref: 'W1', customer: 'Sprouts', product: 'BC', quantity: 1, pack_size: 250, cards: 250, lane: 'press_run', art_files: 0 }],
    job_ticket: null, sheet: null, lines_with_art: 0, docket_send_enabled: false, docket_host: null,
    audit: [{ id: 'a1', timestamp: doneAt.toISOString(), action: 'release_unit_marked_done', user_id: by, details: { steps_skipped: 3 } }],
  };
}

const getBatchPage = vi.fn();
vi.mock('../../../api/production', () => ({ getBatchPage: () => getBatchPage(), openJobTicket: vi.fn(), markBatchDone: vi.fn() }));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

// Shop-local dates (9 Dec 2026): these expectations were written on the test
// runner's clock; the zone is passed so they read exactly as before.
const RUNNER_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;


// Shop-local dates (9 Dec 2026): the expected "09:23" is built from local
// time (setHours), so the zone given is the runner's own; null mounts with no
// zone, as on first load before the shell answers.
function mount(zone: string | null = RUNNER_ZONE) {
  const page = (
    <MemoryRouter initialEntries={['/production/batches/u-7']}>
      <Routes>
        <Route path="/production/batches/:unitId" element={<BatchPage />} />
      </Routes>
    </MemoryRouter>
  );
  return render(zone ? <ShopTimezoneForTests zone={zone}>{page}</ShopTimezoneForTests> : page);
}

describe('a marked-done batch, in the Actions box', () => {
  it('says marked done, when and by you, where the buttons were; no button is offered', async () => {
    getBatchPage.mockResolvedValue(factsMarkedDoneBy('u-me'));
    mount();
    const actions = within(await screen.findByTestId('batch-actions'));
    expect(actions.getByTestId('marked-done-line')).toHaveTextContent('Marked done 09:23 by you; nothing more to do');
    expect(actions.queryByTestId('mark-done')).not.toBeInTheDocument();
    expect(actions.queryByTestId('push-out')).not.toBeInTheDocument();
    expect(actions.queryByTestId('propose-short-run')).not.toBeInTheDocument();
  });

  it('names no one when someone else marked it (the facts carry no name)', async () => {
    getBatchPage.mockResolvedValue(factsMarkedDoneBy('u-other'));
    mount();
    const actions = within(await screen.findByTestId('batch-actions'));
    expect(actions.getByTestId('marked-done-line')).toHaveTextContent('Marked done 09:23; nothing more to do');
  });

  it('with no zone known, says marked done without a time, never the browser\'s clock', async () => {
    getBatchPage.mockResolvedValue(factsMarkedDoneBy('u-me'));
    mount(null);
    const actions = within(await screen.findByTestId('batch-actions'));
    const line = actions.getByTestId('marked-done-line');
    expect(line.textContent).toBe('Marked done by you; nothing more to do');
    expect(line.textContent).not.toContain('09:23');
    expect(line.textContent).not.toMatch(/\d\d:\d\d/);
  });
});

describe('markedDoneLine', () => {
  it('carries the date when the batch was marked done on another day', () => {
    const at = new Date(2026, 10, 28, 16, 5); // 28 Nov 2026 16:05, local
    const now = new Date(2026, 10, 30, 9, 0);
    expect(markedDoneLine({ marked_done_at: at.toISOString(), marked_done_by_id: 'u-me' }, 'u-me', RUNNER_ZONE, now)).toBe('Marked done 28 Nov 16:05 by you; nothing more to do');
    expect(markedDoneLine({ marked_done_at: at.toISOString(), marked_done_by_id: 'u-me' }, null, RUNNER_ZONE, now)).toBe('Marked done 28 Nov 16:05; nothing more to do');
  });

  it('is empty for a batch not marked done', () => {
    expect(markedDoneLine({ marked_done_at: null, marked_done_by_id: null }, 'u-me', RUNNER_ZONE)).toBe('');
  });
});
