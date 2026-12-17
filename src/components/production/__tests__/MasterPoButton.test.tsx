import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GoesWithIt from '../GoesWithIt';
import { openMasterPo } from '../../../api/production';
import { clearSession, setSession } from '../../../api/client';
import type { BatchPage as BatchPageFacts } from '../../../types/batchPage';

/** Master PO (Andrew, 16 Dec 2026): one PO page per order, in slot order,
 * opened from the batch page beside the job ticket. The button calls
 * GET /release-units/{id}/master-po; a refusal says why in words; a reader
 * (read-only batch page) gets no button. */

function facts(): BatchPageFacts {
  return {
    summary: {
      unit_id: 'u-7', batch_number: 7, scan_code: 'TK-7', business_entities: ['SSUS'], tags: [], stock: '80#', channel: 'press_run', used: 4, capacity: 24, blanks: 20, half: false, full: false, orders: 1, lines: 1,
      channels: ['taylor'], oldest_line_ref: 'W1', oldest_line_age_seconds: 3600, release_state: null, docket_number: null, released_at: null, released_by_id: null, cancelled: false, marked_done_at: null, marked_done_by_id: null,
      fill_candidates: [], fillable_slots: 0, line_item_ids: ['l1'],
    },
    lines: [{ line_item_id: 'l1', order_id: 'o1', order_ref: 'W1', customer: 'Test Hotel', product: 'BC', quantity: 1, pack_size: 250, cards: 250, lane: 'press_run', art_files: 0 }],
    job_ticket: null, sheet: null, lines_with_art: 0, docket_send_enabled: false, docket_host: null,
    audit: [],
  };
}

function renderBlock(readOnly = false) {
  return render(
    <MemoryRouter>
      <GoesWithIt unitId="u-7" facts={facts()} readOnly={readOnly} />
    </MemoryRouter>,
  );
}

describe('the Master PO button', () => {
  let opened: { location: { href: string }; opener: unknown; close: () => void };
  let calls: string[];

  beforeEach(() => {
    setSession({ access_token: 'h.e30.tok', token_type: 'bearer', expires_in: 900 });
    calls = [];
    opened = { location: { href: '' }, opener: {}, close: vi.fn() };
    vi.stubGlobal('open', vi.fn(() => opened));
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:master-po'), revokeObjectURL: vi.fn() }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearSession();
  });

  it('opens the master PO for this batch in a new tab', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(url);
      // A string body, not a Blob: under jsdom the global Blob is jsdom's (no .stream()), which Node 22's Response cannot read.
      return new Response('%PDF-1.4', { status: 200, headers: { 'Content-Type': 'application/pdf' } });
    }));
    renderBlock();
    await userEvent.click(screen.getByTestId('open-master-po'));
    await waitFor(() => expect(opened.location.href).toBe('blob:master-po'));
    expect(calls).toEqual(['/api/release-units/u-7/master-po']);
    expect(screen.getByText('One page per order, in the order they sit on the sheet.')).toBeTruthy();
  });

  it('says why in words when the server refuses, and closes the empty tab', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    renderBlock();
    await userEvent.click(screen.getByTestId('open-master-po'));
    expect(await screen.findByTestId('ticket-refusal')).toHaveTextContent(
      "Refused: The master PO isn't made for this batch yet, or it belongs to a shop you're not signed in to.",
    );
    expect(opened.close).toHaveBeenCalled();
  });

  it('is not offered on a read-only batch page', () => {
    renderBlock(true);
    expect(screen.queryByTestId('open-master-po')).toBeNull();
  });

  it('asks the master-po route, never the ticket', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(url);
      // A string body, not a Blob: under jsdom the global Blob is jsdom's (no .stream()), which Node 22's Response cannot read.
      return new Response('%PDF-1.4', { status: 200 });
    }));
    await openMasterPo('u-9', window);
    expect(calls).toEqual(['/api/release-units/u-9/master-po']);
  });
});
