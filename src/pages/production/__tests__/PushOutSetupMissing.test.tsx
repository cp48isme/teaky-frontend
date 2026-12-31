// Guardian 15:24 A (31 Dec 2026): a missing DocketManager setup never stops
// the floor. With sending off the push-out is recorded and nothing is sent,
// whether or not the Docket order can be built; with sending on the button
// still needs the rendered order. setup_missing (backend #575) is listed in
// the server's own sentences.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PushOutConfirmPage, { SENDING_OFF_RECORDED, resultSha } from '../PushOutConfirmPage';
import type { PushOutPreview, PushOutResult } from '../../../types/production';
import type { BatchPage as BatchPageFacts } from '../../../types/batchPage';

const CUSTOMER_SENTENCE = 'docket customer not configured: No Docket customer is configured for the channel "taylor".';
const SITE_SENTENCE = 'No DocketManager site (an https address) is set up for this shop in its DocketManager settings.';
const HINT = 'The button stays off until the Docket order above has rendered.';

const built: PushOutPreview = {
  unit_id: 'u-150', batch_number: 150, stock: '120#', used: 24, capacity: 24, blanks: 0, orders: 2, lines: 3,
  docket_send_enabled: false, docket_host: null, existing_docket_number: null,
  payload: { service_name: 'Taylor Interface', service_transaction_id: 't', service_url: 'https://x', customer_id: '2908', customer_name: 'RGI Publications', contact_name: 'Jeni', contact_phone: '', contact_email: '', order_id: '150', order_date: '12/31/2026 09:00:00 AM', order_name: 'BC Batch120# 150', item_code: '18503', item_name: 'BC Batch120# 150', quantity: 250, item_total: '480.00', description: 'W1', pos: ['W1'], cards: 6000 },
  payload_xml: '<?xml version="1.0"?><ImportOrderRequest><OrderName>BC Batch120# 150</OrderName></ImportOrderRequest>',
  payload_sha256: 'abc', payload_problem: null,
  files: [],
  setup_missing: [],
};
const unbuilt: PushOutPreview = {
  ...built, payload: null, payload_xml: null, payload_sha256: null,
  payload_problem: CUSTOMER_SENTENCE, payload_missing: 'docket_customer', setup_missing: [CUSTOMER_SENTENCE],
};

let preview: PushOutPreview = built;
let result: PushOutResult;
const pushOut = vi.fn(() => Promise.resolve(result));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])), proposeAction: vi.fn(), approveProposal: vi.fn(), declineProposal: vi.fn() }));
vi.mock('../../../api/team', () => ({ listMembers: vi.fn(() => Promise.resolve([])) }));
const batchPage: BatchPageFacts = {
  summary: { unit_id: 'u-150', batch_number: 150, scan_code: 'TK-150', business_entities: ['SSUS'], tags: [], stock: '120#', channel: 'press_run', used: 24, capacity: 24, blanks: 0, half: false, full: true, orders: 2, lines: 3, channels: ['taylor'], oldest_line_ref: 'W1', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null, fill_candidates: [], fillable_slots: 0, line_item_ids: [] },
  lines: [],
  job_ticket: null,
  sheet: null,
  lines_with_art: 0,
  docket_send_enabled: false,
  docket_host: null,
  audit: [],
};
vi.mock('../../../api/production', () => ({
  getPushOutPreview: vi.fn(() => Promise.resolve(preview)),
  getBatchPage: vi.fn(() => Promise.resolve(batchPage)),
  openJobTicket: vi.fn(() => Promise.resolve()),
  pushOut: (...args: unknown[]) => pushOut(...(args as [])),
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/production/batches/u-150/push-out']}>
      <Routes>
        <Route path="/production/batches/:unitId/push-out" element={<PushOutConfirmPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const recorded = (over: Partial<PushOutResult>): PushOutResult => ({
  unit_id: 'u-150', attempted_at: 'now', sent: false, docket_send_enabled: false, docket_number: null, needs_human: false, reason: null, release_state: null, payload_sha256: null, setup_missing: [], ...over,
});

beforeEach(() => {
  pushOut.mockClear();
  preview = built;
  result = recorded({});
});

describe('sending off: a missing setup never stops the push-out (point 2)', () => {
  it('the button is on with no Docket order built, and pressing it records the push-out', async () => {
    preview = unbuilt;
    result = recorded({ setup_missing: [CUSTOMER_SENTENCE] });
    renderPage();
    const button = await screen.findByRole('button', { name: /Push out 150/ });
    await waitFor(() => expect(button).not.toBeDisabled());
    await userEvent.setup().click(button);
    expect(pushOut).toHaveBeenCalledTimes(1);
  });
});

describe('sending on: the button still needs the rendered Docket order (point 2)', () => {
  it('stays disabled without a rendered payload, and pressing it sends nothing', async () => {
    preview = { ...unbuilt, docket_send_enabled: true, docket_host: 'shop.docketmanager.net' };
    renderPage();
    const button = await screen.findByRole('button', { name: /Push out 150/ });
    expect(button).toBeDisabled();
    await userEvent.setup().click(button);
    expect(pushOut).not.toHaveBeenCalled();
  });

  it('is on once the payload has rendered', async () => {
    preview = { ...built, docket_send_enabled: true, docket_host: 'shop.docketmanager.net' };
    renderPage();
    const button = await screen.findByRole('button', { name: /Push out 150/ });
    await waitFor(() => expect(button).not.toBeDisabled());
    expect(screen.getByTestId('docket-payload').textContent).toContain('BC Batch120# 150');
  });
});

describe('the payload-missing block (point 3)', () => {
  it('sending off: says the push-out is recorded, not that the button stays off, and lists setup_missing', async () => {
    preview = unbuilt;
    renderPage();
    const block = await screen.findByTestId('payload-missing');
    expect(block).not.toHaveTextContent('The button stays off until it is set.');
    expect(screen.getByTestId('payload-missing-recorded')).toHaveTextContent(SENDING_OFF_RECORDED);
    expect(screen.getByTestId('setup-missing')).toHaveTextContent('To be set before sending can be turned on:');
    expect(screen.getAllByTestId('setup-missing-item').map((item) => item.textContent)).toEqual([CUSTOMER_SENTENCE]);
  });

  it('sending off: lists setup_missing when the order builds but the site is missing (no payload_problem)', async () => {
    preview = { ...built, setup_missing: [SITE_SENTENCE] };
    renderPage();
    await screen.findByTestId('docket-payload');
    expect(screen.queryByTestId('payload-missing')).toBeNull();
    expect(screen.getAllByTestId('setup-missing-item').map((item) => item.textContent)).toEqual([SITE_SENTENCE]);
    await waitFor(() => expect(screen.getByRole('button', { name: /Push out 150/ })).not.toBeDisabled());
  });

  it('sending off: no list when setup_missing is empty or absent', async () => {
    const { setup_missing: _omit, ...older } = built;
    void _omit;
    preview = older;
    renderPage();
    await screen.findByTestId('docket-payload');
    expect(screen.queryByTestId('setup-missing')).toBeNull();
  });

  it('sending on: keeps "The button stays off until it is set." and still lists setup_missing', async () => {
    preview = { ...unbuilt, docket_send_enabled: true, docket_host: 'shop.docketmanager.net' };
    renderPage();
    const block = await screen.findByTestId('payload-missing');
    expect(block).toHaveTextContent('The button stays off until it is set.');
    expect(screen.queryByTestId('payload-missing-recorded')).toBeNull();
    expect(screen.getAllByTestId('setup-missing-item').map((item) => item.textContent)).toEqual([CUSTOMER_SENTENCE]);
  });
});

describe('the hint under the button (point 4)', () => {
  it('sending off: never shows, even while the button is off', async () => {
    // A Docket number already recorded keeps the button off; the hint about
    // the order rendering is not the reason, and with sending off it never shows.
    preview = { ...unbuilt, existing_docket_number: '18502' };
    renderPage();
    const button = await screen.findByRole('button', { name: /Push out 150/ });
    expect(button).toBeDisabled();
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it('sending off with no order built: the button is on and the hint does not show', async () => {
    preview = unbuilt;
    renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: /Push out 150/ })).not.toBeDisabled());
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it('sending on without a rendered order: the hint shows', async () => {
    preview = { ...unbuilt, docket_send_enabled: true, docket_host: 'shop.docketmanager.net' };
    renderPage();
    expect(await screen.findByText(HINT)).toBeInTheDocument();
  });
});

describe('the result panel (point 5)', () => {
  it('sending off: a null payload sha256 reads "none, the order could not be built", and setup_missing is shown', async () => {
    preview = unbuilt;
    result = recorded({ setup_missing: [CUSTOMER_SENTENCE, SITE_SENTENCE] });
    renderPage();
    const button = await screen.findByRole('button', { name: /Push out 150/ });
    await waitFor(() => expect(button).not.toBeDisabled());
    await userEvent.setup().click(button);
    const panel = await screen.findByTestId('push-result');
    expect(screen.getByTestId('result-sha')).toHaveTextContent('none, the order could not be built');
    const listed = screen.getByTestId('result-setup-missing');
    expect(listed).toHaveTextContent('To be set before sending can be turned on:');
    expect(listed).toHaveTextContent(CUSTOMER_SENTENCE);
    expect(listed).toHaveTextContent(SITE_SENTENCE);
    expect(panel).toContainElement(listed);
  });

  it('sending on: the sha256 shows as sent and no setup list when it is empty', async () => {
    preview = { ...built, docket_send_enabled: true, docket_host: 'shop.docketmanager.net' };
    result = recorded({ sent: true, docket_send_enabled: true, docket_number: '18502', release_state: 'released', payload_sha256: 'abc' });
    renderPage();
    const button = await screen.findByRole('button', { name: /Push out 150/ });
    await waitFor(() => expect(button).not.toBeDisabled());
    await userEvent.setup().click(button);
    await screen.findByTestId('push-result');
    expect(screen.getByTestId('result-sha')).toHaveTextContent(/^abc$/);
    expect(screen.queryByTestId('result-setup-missing')).toBeNull();
  });

  it('resultSha: null reads in words, a value is shown as it is', () => {
    expect(resultSha({ payload_sha256: null })).toBe('none, the order could not be built');
    expect(resultSha({ payload_sha256: 'deadbeef' })).toBe('deadbeef');
  });
});
