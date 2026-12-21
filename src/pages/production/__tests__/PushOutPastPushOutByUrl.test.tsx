import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import PushOutConfirmPage, { pastPushOutSentence } from '../PushOutConfirmPage';
import type { PushOutPreview } from '../../../types/production';
import type { BatchPage as BatchPageFacts } from '../../../types/batchPage';

/** W7 by URL (Clayton's word, 6 Dec 2026, 17:50): the push-out page opened by
 * URL for a batch already past push-out (batch 101: in production, no Docket
 * number, sending off) says why and offers no push. */

const preview: PushOutPreview = {
  unit_id: 'u-101', batch_number: 101, stock: '120#', used: 24, capacity: 24, blanks: 0, orders: 7, lines: 9,
  docket_send_enabled: false, docket_host: null, existing_docket_number: null,
  payload: { service_name: 'Taylor Interface', service_transaction_id: 't', service_url: 'https://x', customer_id: '2908', customer_name: 'RGI Publications', contact_name: 'Jeni', contact_phone: '', contact_email: '', order_id: '139', order_date: '11/6/2026 09:00:00 AM', order_name: 'BC Batch120# 139', item_code: '18503', item_name: 'BC Batch120# 139', quantity: 250, item_total: '480.00', description: 'W1 W2', pos: ['W1', 'W2'], cards: 6000 },
  payload_xml: '<?xml version="1.0"?><ImportOrderRequest><OrderName>BC Batch120# 139</OrderName></ImportOrderRequest>',
  payload_sha256: 'abc', payload_problem: null,
  files: [{ kind: 'job_ticket', filename: 'job-ticket-139.pdf', sha256: 'deadbeef', size_bytes: 38599 }],
};

const batchPage: BatchPageFacts = {
  summary: { unit_id: 'u-101', batch_number: 101, scan_code: 'TK-139', business_entities: ['SSUS'], tags: [], stock: '120#', channel: 'press_run', used: 24, capacity: 24, blanks: 0, half: false, full: true, orders: 7, lines: 9, channels: ['taylor'], oldest_line_ref: 'W1', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null, fill_candidates: [], fillable_slots: 0, line_item_ids: [], path: { step: 'in_production', since: null, waiting_on: [] } } as BatchPageFacts['summary'],
  lines: [],
  job_ticket: { kind: 'job_ticket', filename: 'job-ticket-139.pdf', sha256: 'deadbeef', size_bytes: 38599, generated_at: '2026-11-28T09:00:00Z' },
  sheet: null,
  lines_with_art: 0,
  docket_send_enabled: false,
  docket_host: null,
  audit: [],
};

const pushOut = vi.fn();
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/production', () => ({
  getPushOutPreview: vi.fn(() => Promise.resolve(preview)),
  getBatchPage: vi.fn(() => Promise.resolve(batchPage)),
  openJobTicket: vi.fn(() => Promise.resolve()),
  pushOut: (...args: unknown[]) => pushOut(...(args as [])),
}));

describe('the push-out page for a batch already past push-out', () => {
  it('says why and the button stays off', async () => {
    render(
      <MemoryRouter initialEntries={['/production/batches/u-101/push-out']}>
        <Routes>
          <Route path="/production/batches/:unitId/push-out" element={<PushOutConfirmPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('past-push-out')).toHaveTextContent('Batch 101 is already in production, so it is not pushed out again.');
    const button = await screen.findByRole('button', { name: /Push out 101|Record again/ });
    await waitFor(() => expect(screen.getByTestId('docket-payload')).toBeInTheDocument());
    expect(button).toBeDisabled();
    expect(pushOut).not.toHaveBeenCalled();
  });

  it('words each way a batch is past push-out, and nothing for one that is not', () => {
    const s = (over: Record<string, unknown>) => ({ batch_number: 7, docket_number: null, release_state: null, path: null, ...over }) as Parameters<typeof pastPushOutSentence>[0];
    expect(pastPushOutSentence(s({ path: { step: 'shipped', since: null, waiting_on: [] } }))).toBe('Batch 7 is already shipped, so it is not pushed out again.');
    expect(pastPushOutSentence(s({ path: { step: 'pushed_out', since: null, waiting_on: [] } }))).toBe('Batch 7 is already pushed out, so it is not pushed out again.');
    expect(pastPushOutSentence(s({ release_state: 'released' }))).toBe('Batch 7 is already in production, so it is not pushed out again.');
    expect(pastPushOutSentence(s({ path: { step: 'batched', since: null, waiting_on: [] } }))).toBeNull();
    // Bead mnno: recorded with sending off, the confirm page still takes Record again.
    expect(pastPushOutSentence(s({ path: { step: 'pushed_out', since: null, waiting_on: [], recorded_not_sent: true } }))).toBeNull();
    // A Docket number has its own line already ("Already in DocketManager as order #…").
    expect(pastPushOutSentence(s({ docket_number: '85999' }))).toBeNull();
    expect(pastPushOutSentence(null)).toBeNull();
  });
});
