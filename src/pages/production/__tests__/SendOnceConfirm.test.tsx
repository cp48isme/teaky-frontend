import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PushOutConfirmPage, { resultReasonLine, resultText, sendOnceMatches } from '../PushOutConfirmPage';
import type { PushOutPreview, PushOutResult } from '../../../types/production';
import type { BatchPage as BatchPageFacts } from '../../../types/batchPage';

/** Send this batch once (backend send-batch-once, Clayton 15 Dec 2026): the
 * panel on the push-out confirm page. */

const preview: PushOutPreview = {
  unit_id: 'u-139', batch_number: 139, stock: '120#', used: 24, capacity: 24, blanks: 0, orders: 7, lines: 9,
  docket_send_enabled: false, docket_host: 'single.docketmanager.test', existing_docket_number: null,
  payload: { service_name: 'Taylor Interface', service_transaction_id: 't', service_url: 'https://x', customer_id: '2908', customer_name: 'RGI Publications', contact_name: 'Jeni', contact_phone: '', contact_email: '', order_id: '139', order_date: '11/6/2026 09:00:00 AM', order_name: 'BC Batch120# 139', item_code: '18503', item_name: 'BC Batch120# 139', quantity: 250, item_total: '480.00', description: 'W1 W2', pos: ['W1', 'W2'], cards: 6000 },
  payload_xml: '<?xml version="1.0"?><ImportOrderRequest><OrderName>BC Batch120# 139</OrderName></ImportOrderRequest>',
  payload_sha256: 'abc', payload_problem: null,
  files: [],
  send_once_offered: true,
};

const sent: PushOutResult = { unit_id: 'u-139', attempted_at: 'now', sent: true, docket_send_enabled: false, docket_number: '87001', needs_human: false, reason: null, release_state: 'released', payload_sha256: 'f00d', send_once: true };

let current: PushOutPreview = preview;
const sendOnce = vi.fn((_unitId: string, _n: number) => Promise.resolve(sent));
const pushOut = vi.fn();
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
const batchPage: BatchPageFacts = {
  summary: { unit_id: 'u-139', batch_number: 139, scan_code: 'TK-139', business_entities: ['SSUS'], tags: [], stock: '120#', channel: 'press_run', used: 24, capacity: 24, blanks: 0, half: false, full: true, orders: 7, lines: 9, channels: ['taylor'], oldest_line_ref: 'W1', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null, fill_candidates: [], fillable_slots: 0, line_item_ids: [] },
  lines: [],
  job_ticket: null,
  sheet: null,
  lines_with_art: 0,
  docket_send_enabled: false,
  docket_host: null,
  audit: [],
};
vi.mock('../../../api/production', () => ({
  getPushOutPreview: vi.fn(() => Promise.resolve(current)),
  getBatchPage: vi.fn(() => Promise.resolve(batchPage)),
  openJobTicket: vi.fn(() => Promise.resolve()),
  pushOut: (...args: unknown[]) => pushOut(...args),
  sendOnce: (unitId: string, n: number) => sendOnce(unitId, n),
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

beforeEach(() => {
  current = preview;
  sendOnce.mockClear();
  pushOut.mockClear();
});

describe('Send this batch once', () => {
  it('is hidden when the server does not offer it (no permission, or another shop)', async () => {
    current = { ...preview, send_once_offered: false };
    renderPage();
    await screen.findByRole('button', { name: /Push out 139/ });
    expect(screen.queryByTestId('send-once')).toBeNull();
  });

  it('is hidden before the server knows of it', async () => {
    const { send_once_offered: _omitted, ...older } = preview;
    current = older;
    renderPage();
    await screen.findByRole('button', { name: /Push out 139/ });
    expect(screen.queryByTestId('send-once')).toBeNull();
  });

  it('is hidden when sending is on for the shop', async () => {
    current = { ...preview, docket_send_enabled: true };
    renderPage();
    await screen.findByRole('button', { name: /Push out 139/ });
    expect(screen.queryByTestId('send-once')).toBeNull();
  });

  it('stays disabled until the typed number matches, then sends once', async () => {
    renderPage();
    const button = await screen.findByTestId('send-once-button');
    expect(screen.getByTestId('send-once-text')).toHaveTextContent('Sending to DocketManager stays off for this shop. This sends batch 139, and only it, to DocketManager at single.docketmanager.test now. Teaky cannot take it back once it is there.');
    expect(button).toBeDisabled();
    const user = userEvent.setup();
    const input = screen.getByTestId('send-once-number');
    await user.type(input, '13');
    expect(button).toBeDisabled();
    await user.type(input, '8');
    expect(button).toBeDisabled();
    await user.clear(input);
    await user.type(input, '139');
    await waitFor(() => expect(button).not.toBeDisabled());
    await user.click(button);
    expect(sendOnce).toHaveBeenCalledTimes(1);
    expect(sendOnce).toHaveBeenCalledWith('u-139', 139);
    expect(pushOut).not.toHaveBeenCalled();
    expect(await screen.findByText('Pushed out and sent. Docket order 87001 recorded on the batch.')).toBeInTheDocument();
    expect(screen.queryByTestId('where-to-turn-on')).toBeNull();
    expect(screen.queryByTestId('send-once')).toBeNull();
  });

  it('stays disabled while push-out would refuse the batch', async () => {
    current = { ...preview, push_out_refusal: 'Batch 139 was cancelled.' };
    renderPage();
    const button = await screen.findByTestId('send-once-button');
    await userEvent.setup().type(screen.getByTestId('send-once-number'), '139');
    expect(button).toBeDisabled();
  });

  it("shows the server's refusal sentence", async () => {
    sendOnce.mockImplementationOnce(() => Promise.reject(new Error('Send once is not set up for this shop. Nothing was sent.')));
    renderPage();
    const button = await screen.findByTestId('send-once-button');
    const user = userEvent.setup();
    await user.type(screen.getByTestId('send-once-number'), '139');
    await waitFor(() => expect(button).not.toBeDisabled());
    await user.click(button);
    expect(await screen.findByText('Send once is not set up for this shop. Nothing was sent.')).toBeInTheDocument();
  });
});

describe('a send-once whose answer did not come back (Guardian 18 Dec 15:10, item 6)', () => {
  const timedOut: PushOutResult = { ...sent, sent: false, docket_number: null, needs_human: true, reason: 'the send raised before an answer was read: ReadTimeout: timed out', release_state: 'needs_human' };

  it('the confirm page tells the person to check DocketManager first, and says neither sent nor not sent', async () => {
    sendOnce.mockImplementationOnce(() => Promise.resolve(timedOut));
    renderPage();
    const button = await screen.findByTestId('send-once-button');
    const user = userEvent.setup();
    await user.type(screen.getByTestId('send-once-number'), '139');
    await waitFor(() => expect(button).not.toBeDisabled());
    await user.click(button);
    const result = await screen.findByTestId('push-result');
    const first = result.firstElementChild as HTMLElement;
    expect(first).toHaveTextContent(
      "DocketManager's answer didn't come back. Check DocketManager for batch 139 before doing anything else: it may or may not have arrived.",
    );
    expect(first.textContent ?? '').toMatch(/^DocketManager's answer didn't come back\. Check DocketManager/);
    expect(result.textContent ?? '').not.toMatch(/\bsent\b/i);
    expect(screen.queryByTestId('where-to-turn-on')).toBeNull();
  });

  it('the ordinary push-out texts: unchanged, except an answer that did not come back (Clayton 18 Dec 22:49)', () => {
    const base: PushOutResult = { unit_id: 'u', attempted_at: 'now', sent: false, docket_send_enabled: true, docket_number: null, needs_human: false, reason: null, release_state: null, payload_sha256: 'x' };
    expect(resultText({ ...base, sent: true, docket_number: '18502', release_state: 'released' }, 139)).toBe('Pushed out and sent. Docket order 18502 recorded on the batch.');
    expect(resultText({ ...base, docket_send_enabled: false }, 139)).toBe('Recorded, not sent. Sending to DocketManager is off for this shop.');
    expect(resultText({ ...base, needs_human: true, reason: 'the send raised before an answer was read: ReadTimeout: timed out', release_state: 'needs_human' }, 139)).toBe(
      "DocketManager's answer didn't come back. Check DocketManager for batch 139 before doing anything else: it may or may not have arrived.",
    );
    expect(resultText({ ...base, sent: true, needs_human: true, reason: 'Customer not found.', release_state: 'needs_human' }, 139)).toBe("Sent, but DocketManager's answer needs a person: Customer not found.");
    expect(resultText({ ...base, reason: 'boom' }, 139)).toBe('Not sent: boom');
    expect(resultText({ ...base, send_once: false, needs_human: true, reason: 'r', release_state: 'needs_human' }, 139)).toBe(
      "DocketManager's answer didn't come back. Check DocketManager for batch 139 before doing anything else: it may or may not have arrived.",
    );
  });
});

describe('the result texts', () => {
  it('a typed number matches only exactly', () => {
    expect(sendOnceMatches('139', 139)).toBe(true);
    expect(sendOnceMatches(' 139 ', 139)).toBe(true);
    expect(sendOnceMatches('', 139)).toBe(false);
    expect(sendOnceMatches('1390', 139)).toBe(false);
    expect(sendOnceMatches('0139', 139)).toBe(false);
  });

  it('a send-once that needs a person never reads as recorded, not sent', () => {
    expect(resultText({ ...sent, sent: false, docket_number: null, needs_human: true, reason: 'the send raised before an answer was read: boom', release_state: 'needs_human' }, 139)).toBe(
      "DocketManager's answer didn't come back. Check DocketManager for batch 139 before doing anything else: it may or may not have arrived.",
    );
    expect(resultText({ ...sent, docket_number: null, needs_human: true, reason: 'Customer not found.', release_state: 'needs_human' })).toBe("Sent, but DocketManager's answer needs a person: Customer not found.");
  });
});

describe('the reason on a second line (Guardian 22 Dec 2026 08:40, item 7)', () => {
  const sentence = "DocketManager's answer didn't come back. Check DocketManager for batch 139 before doing anything else: it may or may not have arrived.";
  const refused: PushOutResult = { ...sent, sent: false, docket_number: null, needs_human: true, reason: 'the send raised before an answer was read: DocketHttpError: DocketManager answered HTTP 401: unauthorised', release_state: 'needs_human', delivery: 'refused' };
  const neverConnected: PushOutResult = { ...refused, reason: 'the send raised before an answer was read: ConnectError: refused', delivery: 'not_sent' };
  const unknown: PushOutResult = { ...refused, reason: 'the send raised before an answer was read: ReadTimeout: timed out', delivery: 'unknown', sent: null };

  // Clayton's word, 22 Dec 2026 16:28 Central: a connection never made
  // (delivery not_sent) says nothing reached DocketManager.
  const nothingReached = 'Nothing reached DocketManager for batch 139. A person needs to clear it before it can be sent again.';

  it.each([
    ['a refusal', refused, sentence],
    ['a connection never made', neverConnected, nothingReached],
  ])('%s: the sentence first, the reason on the line below', async (_name, answer, expected) => {
    sendOnce.mockImplementationOnce(() => Promise.resolve(answer));
    renderPage();
    const button = await screen.findByTestId('send-once-button');
    const user = userEvent.setup();
    await user.type(screen.getByTestId('send-once-number'), '139');
    await waitFor(() => expect(button).not.toBeDisabled());
    await user.click(button);
    const result = await screen.findByTestId('push-result');
    const [first, second] = Array.from(result.children) as HTMLElement[];
    expect(first.textContent).toBe(expected);
    expect(second).toHaveAttribute('data-testid', 'push-result-reason');
    expect(second).toHaveTextContent(answer.reason as string);
  });

  it('an answer that did not come back has no second line', async () => {
    sendOnce.mockImplementationOnce(() => Promise.resolve(unknown));
    renderPage();
    const button = await screen.findByTestId('send-once-button');
    const user = userEvent.setup();
    await user.type(screen.getByTestId('send-once-number'), '139');
    await waitFor(() => expect(button).not.toBeDisabled());
    await user.click(button);
    const result = await screen.findByTestId('push-result');
    expect((result.firstElementChild as HTMLElement).textContent).toBe(sentence);
    expect(screen.queryByTestId('push-result-reason')).toBeNull();
  });

  it('only a refusal or a connection never made, and only while it needs a person and was not sent', () => {
    expect(resultReasonLine(refused)).toBe(refused.reason);
    expect(resultReasonLine(neverConnected)).toBe(neverConnected.reason);
    expect(resultReasonLine(unknown)).toBeNull();
    expect(resultReasonLine({ ...refused, delivery: undefined })).toBeNull();
    expect(resultReasonLine({ ...refused, sent: true })).toBeNull();
    expect(resultReasonLine({ ...refused, needs_human: false })).toBeNull();
    expect(resultReasonLine(sent)).toBeNull();
  });

  it('a connection never made reads "Nothing reached DocketManager", on Send once and on an ordinary push', () => {
    expect(resultText(neverConnected, 139)).toBe(nothingReached);
    expect(resultText({ ...neverConnected, send_once: false, docket_send_enabled: true }, 139)).toBe(nothingReached);
    expect(resultText(refused, 139)).toBe(sentence);
    expect(resultText(unknown, 139)).toBe(sentence);
  });
});

describe('the button while a send is in flight (Guardian 22 Dec 2026 08:40, item 7)', () => {
  it('is disabled until the answer comes back, and a second press sends nothing', async () => {
    let answer: (value: PushOutResult) => void = () => undefined;
    sendOnce.mockImplementationOnce(() => new Promise<PushOutResult>((resolve) => { answer = resolve; }));
    renderPage();
    const button = await screen.findByTestId('send-once-button');
    const user = userEvent.setup();
    await user.type(screen.getByTestId('send-once-number'), '139');
    await waitFor(() => expect(button).not.toBeDisabled());
    await user.dblClick(button);
    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveTextContent('Sending…');
    await user.click(button);
    expect(sendOnce).toHaveBeenCalledTimes(1);
    answer(sent);
    await screen.findByTestId('push-result');
    expect(sendOnce).toHaveBeenCalledTimes(1);
  });
});
