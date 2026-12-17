import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BatchPage, { auditText } from '../BatchPage';
import type { BatchPage as BatchPageFacts, BatchPageAuditEntry } from '../../../types/batchPage';

/** Send this batch once (Guardian 06 on backend #514, 17 Dec 2026): after a
 * reload the batch page shows a send-once batch as sent ("Sent once to
 * DocketManager, with sending off"), never "recorded, not sent" — sent and
 * answered, or sent and waiting on a person to check DocketManager. */

const sendOnceRow: BatchPageAuditEntry = {
  id: 'a3',
  timestamp: '2026-12-17T10:00:00Z',
  action: 'docket_send_once',
  user_id: 'u-me',
  details: { batch_number: 139, payload_sha256: 'f00d', host: 'single.docketmanager.test', docket_send_enabled: false, confirm_batch_number: 139 },
};
const releasedRow: BatchPageAuditEntry = {
  id: 'a4',
  timestamp: '2026-12-17T10:00:05Z',
  action: 'docket_send_attempted',
  user_id: null,
  details: { outcome: 'released', sent: true, docket_number: '87001', send_once: true, docket_send_enabled: false },
};
const needsPersonRow: BatchPageAuditEntry = {
  id: 'a4',
  timestamp: '2026-12-17T10:00:30Z',
  action: 'docket_send_attempted',
  user_id: null,
  details: { outcome: 'needs_human', sent: false, reason: 'the send raised before an answer was read: ReadTimeout: timed out', send_once: true, docket_send_enabled: false },
};

function factsWith(release_state: string, docket_number: string | null, audit: BatchPageAuditEntry[]): BatchPageFacts {
  return {
    summary: {
      unit_id: 'u-139', batch_number: 139, scan_code: 'TK-139', business_entities: ['SSUS'], tags: [], stock: '120#', channel: 'press_run', used: 24, capacity: 24, blanks: 0, half: false, full: true, orders: 7, lines: 9,
      channels: ['taylor'], oldest_line_ref: 'W1', oldest_line_age_seconds: 3600, release_state, docket_number, released_at: '2026-12-17T10:00:00Z', released_by_id: 'u-me', cancelled: false, marked_done_at: null, marked_done_by_id: null,
      fill_candidates: [], fillable_slots: 0, line_item_ids: [],
    },
    lines: [],
    job_ticket: null,
    sheet: null,
    lines_with_art: 0,
    docket_send_enabled: false,
    docket_host: 'single.docketmanager.test',
    audit,
  };
}

let current: BatchPageFacts = factsWith('released', '87001', [releasedRow, sendOnceRow]);
const getBatchPage = vi.fn(() => Promise.resolve(current));
vi.mock('../../../api/production', () => ({
  getBatchPage: () => getBatchPage(),
  getReadOnlyBatchPage: vi.fn(),
  openJobTicket: vi.fn(() => Promise.resolve()),
  markBatchDone: vi.fn(),
}));
vi.mock('../../../api/orders', () => ({ listShopTags: vi.fn(() => Promise.resolve({ tags: [] })), listPrinterOrders: vi.fn(() => Promise.resolve([])), updateOrder: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../lib/roles', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../../lib/roles')>()), isShadowReader: () => false, currentUserId: () => 'u-me' }));

function mount() {
  return render(
    <MemoryRouter initialEntries={['/production/batches/u-139']}>
      <Routes>
        <Route path="/production/batches/:unitId" element={<BatchPage readOnly={false} />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  getBatchPage.mockClear();
});

describe('a send-once batch on the batch page', () => {
  it('reads its audit rows as sent, in words', () => {
    expect(auditText(sendOnceRow, 'u-me')).toBe('Sent once to DocketManager, with sending off · by you');
    expect(auditText(releasedRow)).toBe('Push-out · Docket 87001');
    expect(auditText(needsPersonRow)).toBe('Push-out · the send raised before an answer was read: ReadTimeout: timed out');
  });

  it('sent and answered: the audit trail says sent once, and nothing says recorded, not sent', async () => {
    current = factsWith('released', '87001', [releasedRow, sendOnceRow]);
    mount();
    const trail = await screen.findByTestId('batch-audit');
    const entries = within(trail).getAllByTestId('audit-entry');
    expect(entries.map((e) => e.textContent ?? '').some((t) => t.includes('Sent once to DocketManager, with sending off · by you'))).toBe(true);
    expect(screen.queryByTestId('recorded-not-sent')).toBeNull();
    expect(screen.queryByText(/Recorded, not sent/)).toBeNull();
    expect(screen.queryByText('Record again (sending is off)')).toBeNull();
  });

  it('sent and the answer lost (needs a person): still never recorded, not sent', async () => {
    current = factsWith('needs_human', null, [needsPersonRow, sendOnceRow]);
    mount();
    const trail = await screen.findByTestId('batch-audit');
    const texts = within(trail).getAllByTestId('audit-entry').map((e) => e.textContent ?? '');
    expect(texts.some((t) => t.includes('Sent once to DocketManager, with sending off · by you'))).toBe(true);
    expect(texts.some((t) => t.includes('Push-out · the send raised before an answer was read: ReadTimeout: timed out'))).toBe(true);
    expect(screen.queryByTestId('recorded-not-sent')).toBeNull();
    expect(screen.queryByText(/Recorded, not sent/)).toBeNull();
    expect(screen.queryByText('Record again (sending is off)')).toBeNull();
  });
});
