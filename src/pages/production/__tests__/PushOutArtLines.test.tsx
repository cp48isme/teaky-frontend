import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import PushOutConfirmPage from '../PushOutConfirmPage';
import type { PushOutPreview } from '../../../types/production';
import type { BatchPage as BatchPageFacts, BatchPageLine } from '../../../types/batchPage';

/** Bead 70ge (Clayton, 15 Dec 2026): on push-out's confirm, "n of n lines
 * have art" opens into each line with the file it prints from and a link to
 * view it, read from the batch page's own route (GET /release-units/{id}/page). */

const preview: PushOutPreview = {
  unit_id: 'u-101', batch_number: 101, stock: 'BC 120#', used: 2, capacity: 24, blanks: 22, orders: 2, lines: 3,
  docket_send_enabled: false, docket_host: null, existing_docket_number: null,
  payload: null, payload_xml: null, payload_sha256: null, payload_problem: null, files: [],
};
const line = (id: string, ref: string, extra: Partial<BatchPageLine>): BatchPageLine => ({
  line_item_id: id, order_id: `o-${id}`, order_ref: ref, customer: 'Hotel', product: 'PHC_BC', quantity: 1, pack_size: 500, cards: 500, lane: null, art_files: 0, ...extra,
});
const batchPage: BatchPageFacts = {
  summary: { unit_id: 'u-101', batch_number: 101, scan_code: 'TK-101', business_entities: ['SSUS'], tags: [], stock: 'BC 120#', channel: 'press_run', used: 2, capacity: 24, blanks: 22, half: false, full: false, orders: 2, lines: 3, channels: ['taylor'], oldest_line_ref: 'W1', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null, fill_candidates: [], fillable_slots: 0, line_item_ids: [] },
  lines: [
    line('l1', 'W700001', { art_files: 1, art_filename: 'W700001_L1.pdf', art_url: '/uploads/0123456789abcdef0123456789abcdef_W700001_L1.pdf' }),
    line('l2', 'W700002', { art_files: 0, art_filename: null, art_url: null }),
    line('l3', 'W700003', { art_files: 1 }),
  ],
  job_ticket: null,
  sheet: null,
  lines_with_art: 2,
  docket_send_enabled: false,
  docket_host: null,
  audit: [],
};
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/production', () => ({
  getPushOutPreview: vi.fn(() => Promise.resolve(preview)),
  getBatchPage: vi.fn(() => Promise.resolve(batchPage)),
  openJobTicket: vi.fn(() => Promise.resolve()),
  pushOut: vi.fn(),
}));

describe("push-out: each line's art file (70ge)", () => {
  it('opens the art count into each line with its file name and a View link, and closes again', async () => {
    render(
      <MemoryRouter initialEntries={['/production/batches/u-101/push-out']}>
        <Routes>
          <Route path="/production/batches/:unitId/push-out" element={<PushOutConfirmPage />} />
        </Routes>
      </MemoryRouter>,
    );
    const goes = await screen.findByTestId('goes-with-it');
    const toggle = await within(goes).findByRole('button', { name: 'Show each line’s file (3)' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('art-lines')).toBeNull();

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const rows = within(screen.getByTestId('art-lines')).getAllByTestId('art-line');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('W700001');
    expect(within(rows[0]).getByTestId('art-line-file')).toHaveTextContent('W700001_L1.pdf');
    const view = within(rows[0]).getByRole('link', { name: 'View W700001_L1.pdf (W700001, new tab)' });
    expect(view).toHaveAttribute('href', '/uploads/0123456789abcdef0123456789abcdef_W700001_L1.pdf');
    expect(within(rows[1]).getByTestId('art-line-file')).toHaveTextContent('no art');
    expect(within(rows[1]).queryByRole('link')).toBeNull();
    // An older backend counts the file without naming it: said so, no link.
    expect(within(rows[2]).getByTestId('art-line-file')).toHaveTextContent("has art; its name is on the order's files");
    expect(within(rows[2]).queryByRole('link')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Hide each line’s file' }));
    expect(screen.queryByTestId('art-lines')).toBeNull();
  });
});
