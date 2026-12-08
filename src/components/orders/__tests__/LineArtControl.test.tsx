import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as client from '../../../api/client';
import LineArtControl from '../LineArtControl';
import { lineArtSentence, type LineArtOutcome } from '../../../lib/lineArt';
import type { LineArtChange, LineItem } from '../../../types/order';

/** Art on every line (Clayton, 7 Dec 2026; backend art PR): the server's
 * art_change decides what the staff line offers. */

afterEach(() => vi.restoreAllMocks());

const ALLOWED: LineArtChange = { allowed: true, refusal: null, has_art: true, proof_note: null, history: [] };
const line = (change: LineArtChange | null): LineItem => ({ id: 'l1', order_id: 'o1', art_change: change } as unknown as LineItem);
const OUTCOME: LineArtOutcome = { holds_closed: 0, lines_still_waiting: [], lines_placed: 0, holds_opened: [], replaced: true, added: false, proof_note: null, withdrawn_files: [] };
const PRINTER = ['printer_admin'];

describe('art on every staff line', () => {
  it('offers Replace art to a production role and posts the file with the reason', async () => {
    const fetch = vi.spyOn(client, 'authenticatedFetch').mockResolvedValue(new Response(JSON.stringify({ unit: null, outcome: OUTCOME }), { status: 200 }));
    const changed = vi.fn();
    render(<LineArtControl orderId="o1" item={line(ALLOWED)} roles={PRINTER} onChanged={changed} />);
    await userEvent.click(screen.getByTestId('line-art-open'));
    expect(screen.getByTestId('line-art-save')).toBeDisabled();
    await userEvent.upload(screen.getByTestId('line-art-file'), new File(['%PDF-'], 'card.pdf', { type: 'application/pdf' }));
    await userEvent.type(screen.getByTestId('line-art-reason'), 'the hotel sent a fix');
    await userEvent.click(screen.getByTestId('line-art-save'));
    await waitFor(() => expect(changed).toHaveBeenCalled());
    const [path, init] = fetch.mock.calls[0];
    expect(path).toBe('/orders/o1/line-items/l1/art');
    const form = (init as RequestInit).body as FormData;
    expect(form.get('reason')).toBe('the hotel sent a fix');
    expect(screen.getByTestId('line-art-result')).toHaveTextContent('Art replaced. The earlier file is kept.');
  });

  it('says Add art on a line with no art', () => {
    render(<LineArtControl orderId="o1" item={line({ ...ALLOWED, has_art: false })} roles={PRINTER} onChanged={vi.fn()} />);
    expect(screen.getByTestId('line-art-open')).toHaveTextContent('Add art');
  });

  it('shows the refusal in words when the batch is closed', () => {
    const refusal = 'Line 1 is in batch 4, which is closed to new lines (Marked done on 7 Dec). Reopen the batch with a reason first; then its art can be changed here. Nothing was saved.';
    render(<LineArtControl orderId="o1" item={line({ ...ALLOWED, allowed: false, refusal })} roles={PRINTER} onChanged={vi.fn()} />);
    expect(screen.getByTestId('line-art-refusal')).toHaveTextContent(refusal);
    expect(screen.queryByTestId('line-art-open')).toBeNull();
  });

  it('shows the server refusal after a save, and no success', async () => {
    vi.spyOn(client, 'authenticatedFetch').mockResolvedValue(new Response(JSON.stringify({ detail: 'The file is labelled a PDF but its contents are not one. Nothing was saved.' }), { status: 409 }));
    const changed = vi.fn();
    render(<LineArtControl orderId="o1" item={line(ALLOWED)} roles={PRINTER} onChanged={changed} />);
    await userEvent.click(screen.getByTestId('line-art-open'));
    await userEvent.upload(screen.getByTestId('line-art-file'), new File(['words'], 'card.pdf', { type: 'application/pdf' }));
    await userEvent.type(screen.getByTestId('line-art-reason'), 'a fix');
    await userEvent.click(screen.getByTestId('line-art-save'));
    expect(await screen.findByTestId('line-art-result')).toHaveTextContent('Not saved: The file is labelled a PDF but its contents are not one.');
    expect(changed).not.toHaveBeenCalled();
  });

  it('never shows the control to a read-only sign-in, nor without the server field, nor on a cancelled order', () => {
    const { unmount } = render(<LineArtControl orderId="o1" item={line(ALLOWED)} roles={['shadow_reader']} onChanged={vi.fn()} />);
    expect(screen.queryByTestId('line-art-open')).toBeNull();
    unmount();
    const second = render(<LineArtControl orderId="o1" item={line(ALLOWED)} roles={['sales_rep']} onChanged={vi.fn()} />);
    expect(screen.queryByTestId('line-art-open')).toBeNull();
    second.unmount();
    const third = render(<LineArtControl orderId="o1" item={line(null)} roles={PRINTER} onChanged={vi.fn()} />);
    expect(third.container).toBeEmptyDOMElement();
    third.unmount();
    render(<LineArtControl orderId="o1" item={line(ALLOWED)} roles={PRINTER} cancelled onChanged={vi.fn()} />);
    expect(screen.queryByTestId('line-art-open')).toBeNull();
  });

  it('shows the proof note and the earlier files', () => {
    const change = { ...ALLOWED, proof_note: 'The approved proof (version 1) was for an earlier art file; no proof has been approved since the art changed.', history: [{ at: '2026-12-07T10:00:00Z', by_user_id: 'u', by_name: 'Jeni', action: 'line_art_changed', reason: 'a fix', before_url: '/uploads/old.pdf', after_url: '/uploads/new.pdf' }] };
    render(<LineArtControl orderId="o1" item={line(change)} roles={['shadow_reader']} onChanged={vi.fn()} />);
    expect(screen.getByTestId('line-art-proof-note')).toHaveTextContent('approved proof (version 1)');
    expect(screen.getByTestId('line-art-history')).toHaveTextContent('Jeni · a fix · file before');
  });

  it('says the proof note and the withdrawn files after a change', () => {
    expect(lineArtSentence({ ...OUTCOME, replaced: false, added: true, holds_closed: 1, lines_placed: 1 })).toBe('Art added. The hold is closed and the line placed.');
    expect(lineArtSentence({ ...OUTCOME, proof_note: 'The approved proof (version 2) was for the earlier file. No new proof was asked for.', withdrawn_files: [{ kind: 'bundle', filename: 'b.zip', written_to_share_at: '2026-12-07T09:00:00Z' }] })).toBe(
      "Art replaced. The earlier file is kept. The approved proof (version 2) was for the earlier file. No new proof was asked for. Withdrawn, to be rebuilt: the batch's bundle. One was already written to the plant share with the earlier file; rebuild and send it again.",
    );
  });
});
