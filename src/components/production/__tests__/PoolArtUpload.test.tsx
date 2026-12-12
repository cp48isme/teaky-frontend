import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as client from '../../../api/client';
import PoolArtUpload from '../PoolArtUpload';
import { splitHeld } from '../../../lib/held';
import { lineArtSentence, type LineArtOutcome } from '../../../lib/lineArt';
import type { TaylorPoolLine } from '../../../types/production';

/** Clayton, 11 Dec 2026 (17:07): a Taylor pool row on Held whose art no pull
 * can bring takes staff's file, as line art on its written order line. */

afterEach(() => vi.restoreAllMocks());

const PRINTER = ['printer_admin'];
const ADDED: LineArtOutcome = { holds_closed: 1, lines_still_waiting: [], lines_placed: 1, holds_opened: [], replaced: false, added: true, proof_note: null, withdrawn_files: [] };
const CHECK_HELD: LineArtOutcome = { ...ADDED, lines_placed: 0, holds_opened: [{ reason: 'art_preflight', words: 'The art failed its check', detail: 'no bleed' }] };
const STILL_WAITS: LineArtOutcome = { ...ADDED, holds_closed: 0, lines_placed: 0, lines_still_waiting: [2] };

const pool = (over: Partial<TaylorPoolLine> = {}): TaylorPoolLine => ({
  id: 't1', po: 'W636301', line_no: 1, product: 'BB-STD-BC', quantity: 1, pack: 250, cards: 250, source_created_at: '2026-11-06T09:00:00Z', received_at: '2026-11-06T09:12:00Z',
  art_state: 'hold', art_error: 'Taylor no longer has this art file.', held_by: [], stock: '120#', line_item_id: 'l1', order_number: 'ORD-9', order_id: 'o9', upload_offered: true,
  canonical_state: 'written', canonical_error: null, ...over,
});

async function upload(outcome: LineArtOutcome) {
  const fetch = vi.spyOn(client, 'authenticatedFetch').mockResolvedValue(new Response(JSON.stringify({ unit: null, outcome }), { status: 200 }));
  const added = vi.fn();
  render(<PoolArtUpload orderId="o9" lineItemId="l1" roles={PRINTER} onAdded={added} />);
  await userEvent.click(screen.getByTestId('pool-art-open'));
  expect(screen.getByTestId('pool-art-save')).toBeDisabled();
  await userEvent.upload(screen.getByTestId('pool-art-file'), new File(['%PDF-'], 'card.pdf', { type: 'application/pdf' }));
  await userEvent.type(screen.getByTestId('pool-art-reason'), 'Taylor removed the file; the hotel emailed it');
  await userEvent.click(screen.getByTestId('pool-art-save'));
  await waitFor(() => expect(added).toHaveBeenCalled());
  return { fetch, added };
}

describe('staff art on a stuck Taylor pool row', () => {
  it('posts to the line-art route of the written line with the reason, and says what happened in the line-art words', async () => {
    const { fetch, added } = await upload(ADDED);
    const [path, init] = fetch.mock.calls[0];
    expect(path).toBe('/orders/o9/line-items/l1/art');
    expect(((init as RequestInit).body as FormData).get('reason')).toBe('Taylor removed the file; the hotel emailed it');
    expect(added).toHaveBeenCalledWith('Art added. The hold is closed and the line placed.');
    expect(screen.getByTestId('pool-art-result')).toHaveTextContent('Art added. The hold is closed and the line placed.');
  });

  it('says so when the line is held by its check', async () => {
    const { added } = await upload(CHECK_HELD);
    expect(added).toHaveBeenCalledWith('Art added. A new hold opened: The art failed its check (no bleed).');
    expect(lineArtSentence(CHECK_HELD)).toBe('Art added. A new hold opened: The art failed its check (no bleed).');
  });

  it('says so when the order still waits on another line', async () => {
    const { added } = await upload(STILL_WAITS);
    expect(added).toHaveBeenCalledWith('Art added. The hold stays open: line 2 still needs it.');
  });

  it('shows the server refusal and calls nothing', async () => {
    vi.spyOn(client, 'authenticatedFetch').mockResolvedValue(new Response(JSON.stringify({ detail: 'Art must be a PDF, a PNG or a JPEG.' }), { status: 409 }));
    const added = vi.fn();
    render(<PoolArtUpload orderId="o9" lineItemId="l1" roles={PRINTER} onAdded={added} />);
    await userEvent.click(screen.getByTestId('pool-art-open'));
    await userEvent.upload(screen.getByTestId('pool-art-file'), new File(['hi'], 'card.pdf', { type: 'application/pdf' }));
    await userEvent.type(screen.getByTestId('pool-art-reason'), 'a fix');
    await userEvent.click(screen.getByTestId('pool-art-save'));
    expect(await screen.findByTestId('pool-art-result')).toHaveTextContent('Not saved: Art must be a PDF, a PNG or a JPEG.');
    expect(added).not.toHaveBeenCalled();
  });

  it.each([['floor_worker'], ['shadow_reader'], ['billing_contact'], ['end_user'], ['sales_rep']])('shows %s no upload control (the server refuses it 403)', (role) => {
    render(<PoolArtUpload orderId="o9" lineItemId="l1" roles={[role]} onAdded={vi.fn()} />);
    expect(screen.queryByTestId('pool-art-open')).toBeNull();
    expect(screen.queryByTestId('pool-art-upload')).toBeNull();
  });

  it.each([['order_desk'], ['printer_admin'], ['super_admin']])('offers it to %s, who hold the line-art permission', (role) => {
    render(<PoolArtUpload orderId="o9" lineItemId="l1" roles={[role]} onAdded={vi.fn()} />);
    expect(screen.getByTestId('pool-art-open')).toHaveTextContent('Add art');
  });

  it('is on the Held row only when the server offers it and the line is written', () => {
    const now = new Date('2026-11-06T09:52:00Z');
    const offered = splitHeld([], [], [pool()], now).waitingForFact[0];
    expect(offered.poolUpload).toEqual({ orderId: 'o9', lineItemId: 'l1' });
    expect(splitHeld([], [], [pool({ upload_offered: false })], now).waitingForFact[0].poolUpload).toBeNull();
    expect(splitHeld([], [], [pool({ order_id: null, line_item_id: null })], now).waitingForFact[0].poolUpload).toBeNull();
    // An older backend sends neither field: no offer.
    expect(splitHeld([], [], [pool({ order_id: undefined, upload_offered: undefined })], now).waitingForFact[0].poolUpload).toBeNull();
  });
});
