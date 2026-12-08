import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as client from '../api/client';
import HeldFactAnswer from '../components/production/HeldFactAnswer';
import { isFactReason, shipToIsComplete } from '../lib/heldFacts';

/** Held facts (dispatch 7 Dec 2026, item 5; backend held-facts PR): each hold
 * that waits for a fact is answered on its Held card with the fact itself,
 * and the save is disabled until the fact and the evidence are there. */

afterEach(() => vi.restoreAllMocks());

describe('held facts on the Held card', () => {
  it('knows the five reasons a fact answers', () => {
    for (const r of ['ship_to_incomplete', 'ship_to_unparsed', 'art_ambiguous', 'art_missing', 'art_preflight']) expect(isFactReason(r)).toBe(true);
    expect(isFactReason('stock_unknown')).toBe(false);
    expect(shipToIsComplete({ name: 'H', line1: '1 Main', city: 'Austin', state: 'tx', postal_code: '78701', country: 'US' })).toBe(true);
    expect(shipToIsComplete({ name: 'H', line1: '1 Main', city: '', state: 'TX', postal_code: '78701', country: 'US' })).toBe(false);
  });

  it('posts the ship-to with the evidence, the state upper-cased', async () => {
    const request = vi.spyOn(client, 'apiRequest').mockResolvedValue({} as never);
    const answered = vi.fn();
    render(<HeldFactAnswer reason="ship_to_incomplete" unitId="u1" holdId="h1" onAnswered={answered} />);
    expect(screen.getByTestId('fact-save')).toBeDisabled();
    await userEvent.type(screen.getByTestId('ship-name'), 'Hotel Example');
    await userEvent.type(screen.getByTestId('ship-line1'), '1 Main St');
    await userEvent.type(screen.getByTestId('ship-city'), 'Austin');
    await userEvent.type(screen.getByTestId('ship-state'), 'tx');
    await userEvent.type(screen.getByTestId('ship-zip'), '78701');
    await userEvent.type(screen.getByTestId('fact-note'), 'Pat by email, 7 Dec');
    await userEvent.click(screen.getByTestId('fact-save'));
    await waitFor(() => expect(answered).toHaveBeenCalled());
    expect(request).toHaveBeenCalledWith('/release-units/u1/holds/h1/ship-to', {
      method: 'POST',
      body: JSON.stringify({
        address: { name: 'Hotel Example', line1: '1 Main St', line2: '', city: 'Austin', state: 'TX', postal_code: '78701', country: 'US' },
        evidence_kind: 'email',
        evidence_note: 'Pat by email, 7 Dec',
      }),
    });
    expect(screen.getByTestId('fact-result')).toHaveTextContent('Ship-to saved.');
  });

  it('lists the zip and posts the one PDF picked', async () => {
    const request = vi.spyOn(client, 'apiRequest').mockImplementation(async (path: string) => {
      if (path.endsWith('/art-files')) return { line_item_id: 'l1', kept: true, files: [{ name: 'front.pdf', size_bytes: 10 }, { name: 'back.pdf', size_bytes: 9 }], detail: '' } as never;
      return {} as never;
    });
    const answered = vi.fn();
    render(<HeldFactAnswer reason="art_ambiguous" unitId="u1" holdId="h1" onAnswered={answered} />);
    await userEvent.selectOptions(await screen.findByTestId('art-pick'), 'front.pdf');
    await userEvent.type(screen.getByTestId('fact-note'), 'Jeni chose the front');
    await userEvent.click(screen.getByTestId('fact-save'));
    await waitFor(() => expect(answered).toHaveBeenCalled());
    expect(request).toHaveBeenCalledWith('/release-units/u1/holds/h1/art-pick', { method: 'POST', body: JSON.stringify({ name: 'front.pdf', evidence_kind: 'email', evidence_note: 'Jeni chose the front' }) });
  });

  it('offers an upload when the zip was not kept, and sends it as a form', async () => {
    vi.spyOn(client, 'apiRequest').mockResolvedValue({ line_item_id: 'l1', kept: false, files: [], detail: 'Upload the PDF for this line instead.' } as never);
    const fetch = vi.spyOn(client, 'authenticatedFetch').mockResolvedValue(new Response('{}', { status: 200 }));
    const answered = vi.fn();
    render(<HeldFactAnswer reason="art_ambiguous" unitId="u1" holdId="h1" onAnswered={answered} />);
    expect(await screen.findByText('Upload the PDF for this line instead.')).toBeInTheDocument();
    await userEvent.upload(screen.getByTestId('art-file'), new File(['%PDF'], 'card.pdf', { type: 'application/pdf' }));
    await userEvent.type(screen.getByTestId('fact-note'), 'Sent by the hotel');
    await userEvent.click(screen.getByTestId('fact-save'));
    await waitFor(() => expect(answered).toHaveBeenCalled());
    const [path, init] = fetch.mock.calls[0];
    expect(path).toBe('/release-units/u1/holds/h1/art-upload');
    const form = (init as RequestInit).body as FormData;
    expect((form.get('file') as File).name).toBe('card.pdf');
    expect(form.get('evidence_note')).toBe('Sent by the hotel');
  });

  it('shows the server words when an upload is refused, and does not report success', async () => {
    vi.spyOn(client, 'authenticatedFetch').mockResolvedValue(new Response(JSON.stringify({ detail: 'Art must be a PDF, a PNG or a JPEG.' }), { status: 409 }));
    const answered = vi.fn();
    render(<HeldFactAnswer reason="art_missing" unitId="u1" holdId="h1" onAnswered={answered} />);
    await userEvent.upload(screen.getByTestId('art-file'), new File(['%PDF'], 'card.pdf', { type: 'application/pdf' }));
    await userEvent.type(screen.getByTestId('fact-note'), 'Sent by the hotel');
    await userEvent.click(screen.getByTestId('fact-save'));
    expect(await screen.findByTestId('fact-result')).toHaveTextContent('Not saved: Art must be a PDF, a PNG or a JPEG.');
    expect(answered).not.toHaveBeenCalled();
  });

  it('accepts a held preflight only with a reason of three or more characters', async () => {
    const request = vi.spyOn(client, 'apiRequest').mockResolvedValue({} as never);
    render(<HeldFactAnswer reason="art_preflight" unitId="u1" holdId="h1" onAnswered={vi.fn()} />);
    await userEvent.type(screen.getByTestId('preflight-reason'), 'ok');
    expect(screen.getByTestId('fact-save')).toBeDisabled();
    await userEvent.type(screen.getByTestId('preflight-reason'), ' as sent');
    await userEvent.click(screen.getByTestId('fact-save'));
    await waitFor(() => expect(request).toHaveBeenCalledWith('/release-units/u1/holds/h1/preflight-accept', { method: 'POST', body: JSON.stringify({ reason: 'ok as sent' }) }));
  });
});
