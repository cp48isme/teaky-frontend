import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import PushOutConfirmPage from '../PushOutConfirmPage';
import type { PushOutPreview } from '../../../types/production';
import type { BatchPage as BatchPageFacts } from '../../../types/batchPage';

const preview: PushOutPreview = {
  unit_id: 'u-139', batch_number: 139, stock: '120#', used: 24, capacity: 24, blanks: 0, orders: 7, lines: 9,
  docket_send_enabled: false, docket_host: null, existing_docket_number: null,
  payload: { service_name: 'Taylor Interface', service_transaction_id: 't', service_url: 'https://x', customer_id: '2908', customer_name: 'RGI Publications', contact_name: 'Jeni', contact_phone: '', contact_email: '', order_id: '139', order_date: '11/6/2026 09:00:00 AM', order_name: 'BC Batch120# 139', item_code: '18503', item_name: 'BC Batch120# 139', quantity: 250, item_total: '480.00', description: 'W1 W2', pos: ['W1', 'W2'], cards: 6000 },
  payload_xml: '<?xml version="1.0"?><ImportOrderRequest><OrderName>BC Batch120# 139</OrderName></ImportOrderRequest>',
  payload_sha256: 'abc', payload_problem: null,
  files: [{ kind: 'job_ticket', filename: 'job-ticket-139.pdf', sha256: 'deadbeef', size_bytes: 38599 }],
};

let resolvePreview: (p: PushOutPreview) => void = () => {};
const pushOut = vi.fn(() => Promise.resolve({ unit_id: 'u-139', attempted_at: 'now', sent: false, docket_send_enabled: false, docket_number: null, needs_human: false, reason: 'docket_send_enabled is false', release_state: null, payload_sha256: 'abc' }));
// t10 c (23 Nov 2026): the page mounts the proposals panel for its batch.
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
// "What goes with it" is the batch page's block (word 28 Nov 2026): the same job ticket, read from the batch page.
const batchPage: BatchPageFacts = {
  summary: { unit_id: 'u-139', batch_number: 139, scan_code: 'TK-139', business_entities: ['SSUS'], tags: [], stock: '120#', channel: 'press_run', used: 24, capacity: 24, blanks: 0, half: false, full: true, orders: 7, lines: 9, channels: ['taylor'], oldest_line_ref: 'W1', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null, fill_candidates: [], fillable_slots: 0, line_item_ids: [] },
  lines: [],
  job_ticket: { kind: 'job_ticket', filename: 'job-ticket-139.pdf', sha256: 'deadbeef', size_bytes: 38599, generated_at: '2026-11-28T09:00:00Z' },
  sheet: null,
  lines_with_art: 0,
  docket_send_enabled: false,
  docket_host: null,
  audit: [],
};
vi.mock('../../../api/production', () => ({
  getPushOutPreview: vi.fn(() => new Promise<PushOutPreview>((resolve) => { resolvePreview = resolve; })),
  getBatchPage: vi.fn(() => Promise.resolve(batchPage)),
  openJobTicket: vi.fn(() => Promise.resolve()),
  pushOut: (...args: unknown[]) => pushOut(...(args as [])),
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/production/batches/u-139/push-out']}>
      <Routes>
        <Route path="/production/batches/:unitId/push-out" element={<PushOutConfirmPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('the push-out confirmation', () => {
  it('cannot be pressed before the Docket payload has rendered, and can after', async () => {
    renderPage();
    // Before the preview arrives there is no confirm button to press at all.
    expect(screen.queryByRole('button', { name: /Push out/ })).toBeNull();
    resolvePreview(preview);
    const button = await screen.findByRole('button', { name: /Push out 139/ });
    // The payload is on screen, so the button is enabled; the files and blanks are shown.
    await waitFor(() => expect(button).not.toBeDisabled());
    expect(screen.getByTestId('docket-payload').textContent).toContain('BC Batch120# 139');
    expect(screen.getByText('job-ticket-139.pdf')).toBeInTheDocument();
    expect(screen.getByText('Empty positions').nextSibling?.textContent).toBe('0');
    expect(screen.getByText('Sending to DocketManager is off for this shop: confirming records this push-out on the batch; nothing is sent.')).toBeInTheDocument();
    expect(screen.getByTestId('confirm-leads')).toHaveTextContent('Records this push-out on the batch; nothing is sent');
    await userEvent.setup().click(button);
    expect(pushOut).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Recorded, not sent. Sending to DocketManager is off for this shop.')).toBeInTheDocument();
  });

  it('stays disabled when the payload cannot be built', async () => {
    renderPage();
    resolvePreview({ ...preview, payload: null, payload_xml: null, payload_sha256: null, payload_problem: 'docket customer not configured: no customer for hotel_portal' });
    const button = await screen.findByRole('button', { name: /Push out 139/ });
    expect(button).toBeDisabled();
    // D7 (declared): which piece is missing, in words, never the stored problem text.
    expect(screen.getByRole('alert').textContent).toContain("part of the shop's DocketManager setup is missing");
    await userEvent.setup().click(button);
    expect(pushOut).toHaveBeenCalledTimes(1); // unchanged from the first test's one call
  });
});

describe('a line placed on a note (W12, backend #430)', () => {
  it('the confirm page lists it before the Docket order', async () => {
    renderPage();
    resolvePreview({
      ...preview,
      note_placed: [
        { line_item_id: 'l1', order_number: 'W1', reason: 'art_missing', what: 'no art file yet', note: null, cleared_by: 'CP', cleared_at: '2026-12-07T18:00:00Z', no_art_file: true, sentence: 'Placed on a note: no art file yet (W1) — cleared by CP.' },
      ],
    });
    const row = await screen.findByTestId('note-placed-row');
    expect(row).toHaveTextContent('Placed on a note: no art file yet (W1) — cleared by CP.');
    expect(row).toHaveAttribute('data-no-art', 'true');
  });
});
