import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BatchesPage from '../pages/production/BatchesPage';
import BatchPage from '../pages/production/BatchPage';
import PushOutConfirmPage from '../pages/production/PushOutConfirmPage';
import { pushedAloneWaiting } from '../components/production/PushedAloneWaiting';
import type { BatchPage as BatchPageFacts } from '../types/batchPage';
import type { BatchSummary, OpenHold, PushOutPreview } from '../types/production';
import { serverHeld, serverOpen } from './fixtures/batchState';

/** Backend #463 (Fable, 8 Dec 2026): a batch push-out would refuse says why,
 * in push-out's own words, exactly once on the Batches list and once on the
 * batch page (push_refused), and the confirm page holds its button off with
 * the same sentence. A held batch already says it in its own words: its
 * holds, with Release kept; only Push out gives way. The Pushed-alone card
 * keeps its filter: a batch Push alone did not make never shows under it. */

const IN_DOCKET = 'Batch 120 holds lines of an order already in DocketManager: ORD-AAA111 (#55501). Nothing was pushed out. A shop admin opens each order and records its DocketManager number again: that takes its lines out of this batch.';
const NO_ART = "Batch 120 holds 1 line(s) placed on a note with no art file (ORD-AAA111): a job with no art can't be printed. Supply the line's art first (a Taylor line: fetch now on Held). Or return the line to the pool from the batch page, with a reason: it leaves the batch and is held for its art again. Nothing was sent.";
const PAST = 'Batch 120 is already in production, so it is not pushed out again.';
const HELD_HOLD: OpenHold = { hold_id: 'h1', reason: 'person_hold', why: 'held by a person: plate cracked', opened_by: 'CP', opened_at: '2026-12-08T10:00:00Z', step: null, line_item_id: null, order_id: null, order_ref: null };

function batch(over: Partial<BatchSummary> = {}): BatchSummary {
  return {
    ...serverOpen(24, 24),
    unit_id: 'u-120', batch_number: 120, scan_code: 'TK-120', business_entities: [], tags: [], stock: '80#', channel: 'press_run', used: 24, capacity: 24, blanks: 0, half: false, full: true, orders: 1, lines: 1,
    channels: ['hotel_portal'], oldest_line_ref: 'ORD-AAA111', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false,
    marked_done_at: null, marked_done_by_id: null, fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'], holds: [], changes_refused: null, push_refused: null, empty: false,
    pushed_alone: false, pushed_alone_at: null, why_not_auto_pushed: null, ...over,
  } as BatchSummary;
}

let rows: BatchSummary[] = [];
let view: 'cards' | 'list' = 'cards';
let pageFacts: BatchPageFacts;
let preview: PushOutPreview;
vi.mock('../api/production', () => ({
  getProductionSettings: vi.fn(() => Promise.resolve({ production_view: view })),
  listBatches: vi.fn(() => Promise.resolve(rows)),
  getBatchPage: vi.fn(() => Promise.resolve(pageFacts)),
  getPushOutPreview: vi.fn(() => Promise.resolve(preview)),
  openJobTicket: vi.fn(),
  markHalfBatch: vi.fn(),
  markBatchDone: vi.fn(),
  pushOut: vi.fn(),
}));
vi.mock('../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

function mountList() {
  return render(
    <MemoryRouter initialEntries={['/production/batches']}>
      <Routes>
        <Route path="/production/batches" element={<BatchesPage readOnly={false} />} />
      </Routes>
    </MemoryRouter>,
  );
}

function mountPage() {
  return render(
    <MemoryRouter initialEntries={['/production/batches/u-120']}>
      <Routes>
        <Route path="/production/batches/:unitId" element={<BatchPage readOnly={false} />} />
      </Routes>
    </MemoryRouter>,
  );
}

function page(summary: BatchSummary): BatchPageFacts {
  return { summary, lines: [], job_ticket: null, sheet: null, lines_with_art: 0, docket_send_enabled: false, docket_host: null, audit: [], changes_refused: null, push_refused: summary.push_refused } as BatchPageFacts;
}

function times(text: string): number {
  return (document.body.textContent ?? '').split(text).length - 1;
}

describe('a refusal push-out would make, on the list and the page', () => {
  for (const [name, sentence] of [['an order already in DocketManager', IN_DOCKET], ['a note-placed line with no art', NO_ART]] as const) {
    it(`${name}: once on the card, Push out and Half batch go, Mark done stays`, async () => {
      rows = [batch({ push_refused: sentence, why_not_auto_pushed: sentence })];
      mountList();
      const card = await screen.findByTestId('batch-card');
      expect(within(card).getByTestId('card-push-refused')).toHaveTextContent(sentence);
      expect(times(sentence)).toBe(1);
      expect(within(card).queryByRole('button', { name: /Push out/ })).toBeNull();
      expect(within(card).queryByRole('button', { name: /Half batch/ })).toBeNull();
      expect(within(card).getByTestId('mark-done')).toBeInTheDocument();
      expect(screen.queryByTestId('pushed-alone-waiting')).toBeNull();
    });

    it(`${name}: once on the batch page, no Push out, Mark done stays`, async () => {
      const b = batch({ push_refused: sentence, why_not_auto_pushed: sentence });
      pageFacts = page(b);
      mountPage();
      expect(await screen.findByTestId('push-refused')).toHaveTextContent(sentence);
      expect(times(sentence)).toBe(1);
      expect(screen.queryByTestId('push-out')).toBeNull();
      expect(screen.getByTestId('mark-done')).toBeInTheDocument();
    });
  }

  it('a held batch says it in its holds, once; Release stays; only Push out gives way (list)', async () => {
    rows = [batch({ ...serverHeld(), holds: [HELD_HOLD], push_refused: null, why_not_auto_pushed: 'Batch 120 is held: held by a person: plate cracked.' })];
    mountList();
    const card = await screen.findByTestId('batch-card');
    expect(within(card).queryByTestId('card-push-refused')).toBeNull();
    expect(times('plate cracked')).toBe(1);
    expect(within(card).getByTestId('held-release')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /^Push out/ })).toBeNull();
  });

  it('a held batch says it in its holds, once; Release stays; only Push out gives way (page)', async () => {
    pageFacts = page(batch({ ...serverHeld(), holds: [HELD_HOLD], push_refused: null }));
    mountPage();
    expect(await screen.findByTestId('batch-held')).toBeInTheDocument();
    expect(screen.queryByTestId('push-refused')).toBeNull();
    expect(times('plate cracked')).toBe(1);
    expect(screen.getByTestId('held-release')).toBeInTheDocument();
    expect(screen.queryByTestId('push-out')).toBeNull();
    expect(screen.getByTestId('mark-done')).toBeInTheDocument();
  });
});

describe('the Pushed-alone card keeps its filter', () => {
  it('a batch Push alone did not make never shows under its title, whatever why_not_auto_pushed says', () => {
    const notAlone = batch({ why_not_auto_pushed: IN_DOCKET, pushed_alone: false });
    const alone = batch({ unit_id: 'u-121', batch_number: 121, pushed_alone: true, pushed_alone_at: '2026-12-08T09:00:00Z', why_not_auto_pushed: 'Made by Push alone: auto-push never sends these; a person pushes it out.' });
    expect(pushedAloneWaiting([notAlone, alone]).map((b) => b.unit_id)).toEqual(['u-121']);
  });
});

describe('the push-out confirm page', () => {
  it('says the refusal once and the button stays off', async () => {
    preview = {
      unit_id: 'u-120', batch_number: 120, stock: '80#', used: 24, capacity: 24, blanks: 0, orders: 1, lines: 1, docket_send_enabled: false, docket_host: null, existing_docket_number: null,
      payload: null, payload_xml: null, payload_sha256: null, payload_problem: null, files: [], push_out_refusal: IN_DOCKET,
    };
    pageFacts = page(batch({ push_refused: IN_DOCKET }));
    render(
      <MemoryRouter initialEntries={['/production/batches/u-120/push-out']}>
        <Routes>
          <Route path="/production/batches/:unitId/push-out" element={<PushOutConfirmPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('push-out-refused')).toHaveTextContent(IN_DOCKET);
    expect(times(IN_DOCKET)).toBe(1);
    expect(screen.getByRole('button', { name: 'Push out 120' })).toBeDisabled();
    expect(screen.queryByText('The button stays off until the Docket order above has rendered.')).toBeNull();
  });
});

describe('every refusal shows once in the cards view and once in the table view', () => {
  for (const sentence of [IN_DOCKET, NO_ART, PAST]) {
    for (const shown of ['cards', 'list'] as const) {
      it(`${shown}: ${sentence.slice(0, 40)}…`, async () => {
        view = shown;
        rows = [batch({ push_refused: sentence })];
        mountList();
        const where = await screen.findByTestId(shown === 'cards' ? 'card-push-refused' : 'batch-row-push-refused');
        expect(where).toHaveTextContent(sentence);
        expect(times(sentence)).toBe(1);
        view = 'cards';
      });
    }
  }

  it('list: a held batch shows its holds, once, with Release, and no refusal row', async () => {
    view = 'list';
    rows = [batch({ ...serverHeld(), holds: [HELD_HOLD], push_refused: null })];
    mountList();
    expect(await screen.findByTestId('batch-row-held')).toBeInTheDocument();
    expect(screen.queryByTestId('batch-row-push-refused')).toBeNull();
    expect(times('plate cracked')).toBe(1);
    expect(screen.getByTestId('held-release')).toBeInTheDocument();
    view = 'cards';
  });
});

describe('the push-out confirm page, a batch already past push-out', () => {
  it('says it once, in red; no grey repeat beside Not now', async () => {
    preview = {
      unit_id: 'u-120', batch_number: 120, stock: '80#', used: 24, capacity: 24, blanks: 0, orders: 1, lines: 1, docket_send_enabled: false, docket_host: null, existing_docket_number: null,
      payload: null, payload_xml: null, payload_sha256: null, payload_problem: null, files: [], push_out_refusal: PAST,
    };
    pageFacts = page(batch({ path: { step: 'in_production', since: null, waiting_on: [] } } as Partial<BatchSummary>));
    render(
      <MemoryRouter initialEntries={['/production/batches/u-120/push-out']}>
        <Routes>
          <Route path="/production/batches/:unitId/push-out" element={<PushOutConfirmPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('past-push-out')).toHaveTextContent(PAST);
    expect(times(PAST)).toBe(1);
    expect(screen.getByRole('button', { name: 'Push out 120' })).toBeDisabled();
  });
});
