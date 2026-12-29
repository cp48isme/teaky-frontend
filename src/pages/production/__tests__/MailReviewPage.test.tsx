import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MailReviewPage from '../MailReviewPage';
import ProductionLayout from '../../../components/production/ProductionLayout';
import { ApiError, clearSession, setSession } from '../../../api/client';
import { getMailReview, listMailReviews } from '../../../api/mailReview';
import { ShopTimezoneForTests } from '../../../contexts/ShopTimezoneContext';
import type { MailReviewCopy, MailReviewItem } from '../../../types/mailReview';

/** C3 (Guardian, 28 Dec 2026): the PageDNA mail review list — mail the
 * intake did not take, kept 7 days, shown here and nowhere else; read only,
 * the body as text, for holders of intake:pull. */

vi.mock('../../../api/mailReview', () => ({ listMailReviews: vi.fn(), getMailReview: vi.fn() }));
vi.mock('../../../api/proposals', () => ({ listProposals: vi.fn(() => Promise.resolve([])) }));
vi.mock('../../../api/organizations', () => ({
  getMyOrganization: vi.fn(),
  getProductionShell: vi.fn(() => Promise.resolve({ organization_id: 'o', name: 'Teaky Sandbox (not a customer)', mark: { url: 'x', alt: 'Teaky', source: 'teaky' } })),
}));

function tokenWith(roles: string[]): string {
  const b64 = (s: string) => btoa(s).replace(/=+$/, '');
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ sub: 'user-1', roles }))}.sig`;
}

const NOW = new Date('2026-12-28T18:00:00Z');

const items: MailReviewItem[] = [
  {
    key: 'msg-b.json',
    received_at: '2026-12-27T18:00:00Z',
    reason: 'unknown_sender',
    reason_text: "The sender's domain is not a PageDNA sender or one of the shop's forwarding mailboxes.",
    from_header: 'Someone <someone@example.net>',
    subject: 'Re: business cards',
    body_withheld: false,
  },
  {
    key: 'msg-a.json',
    received_at: '2026-12-22T06:00:00Z',
    reason: 'unparseable',
    reason_text: 'The email came from a PageDNA sender but could not be read as an order.',
    from_header: 'orders@pagedna.com',
    subject: '',
    body_withheld: true,
  },
];

function copyWith(overrides: Partial<MailReviewCopy>): MailReviewCopy {
  return {
    key: 'msg-b.json',
    received_at: '2026-12-27T18:00:00Z',
    organization_id: 'o',
    reason: 'unknown_sender',
    reason_text: "The sender's domain is not a PageDNA sender or one of the shop's forwarding mailboxes.",
    exception_class: '',
    from_header: 'Someone <someone@example.net>',
    to_header: 'orders@shop.example',
    subject: 'Re: business cards',
    date_header: 'Sun, 27 Dec 2026 11:59:00 -0600',
    message_id: '<m1@example.net>',
    attachments: [{ name: 'proof.pdf', content_type: 'application/pdf', size_bytes: 24576 }],
    body_text: 'Hello, please print these.',
    body_withheld_because: [],
    ...overrides,
  };
}

function renderAt(path: string, allowed?: boolean) {
  return render(
    <ShopTimezoneForTests zone="America/Chicago">
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/production/mail-review" element={<MailReviewPage allowed={allowed} now={NOW} />} />
          <Route path="/production/mail-review/:name" element={<MailReviewPage allowed={allowed} now={NOW} />} />
        </Routes>
      </MemoryRouter>
    </ShopTimezoneForTests>,
  );
}

describe('the mail review list', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSession({ access_token: tokenWith(['printer_admin']), token_type: 'bearer', expires_in: 900 });
  });
  afterEach(() => clearSession());

  it('lists each copy from the response: received, From, subject, the reason in words and the time to deletion; says it is not an order', async () => {
    vi.mocked(listMailReviews).mockResolvedValue(items);
    renderAt('/production/mail-review');
    const rows = await screen.findAllByTestId('mail-review-item');
    expect(rows).toHaveLength(2);
    const notice = screen.getByTestId('mail-review-notice');
    expect(notice).toHaveTextContent('Mail here is not an order.');
    expect(notice).toHaveTextContent('Nothing here becomes an order by itself');
    expect(notice).toHaveTextContent('deleted 7 days after it arrived');

    const first = within(rows[0]!);
    expect(first.getByTestId('mail-review-open')).toHaveTextContent('Re: business cards');
    expect(first.getByTestId('mail-review-open')).toHaveAttribute('href', '/production/mail-review/msg-b.json');
    expect(first.getByTestId('mail-review-from')).toHaveTextContent('Someone <someone@example.net>');
    expect(first.getByTestId('mail-review-received')).toHaveTextContent('27 Dec 12:00');
    expect(first.getByTestId('mail-review-reason')).toHaveTextContent("It came from an address that is neither PageDNA nor one of the shop's forwarding mailboxes.");
    expect(first.getByTestId('mail-review-deletion')).toHaveTextContent('Deleted in about 6 days');

    const second = within(rows[1]!);
    expect(second.getByTestId('mail-review-open')).toHaveTextContent('(subject held back)');
    expect(second.getByTestId('mail-review-reason')).toHaveTextContent('It came from PageDNA, but it could not be read as an order.');
    expect(second.getByTestId('mail-review-deletion')).toHaveTextContent('Deleted in about 12 hours');
    expect(second.getByTestId('mail-review-withheld-flag')).toHaveTextContent('payment details');
  });

  // expectation changed: Clayton's word, 28 Dec 18:20
  // (was: no button whose words name order/delete/remove/accept/take;
  // now: no button and no form at all in the page's own content)
  it('has no button and no form in its own content, on the list', async () => {
    vi.mocked(listMailReviews).mockResolvedValue(items);
    renderAt('/production/mail-review');
    await screen.findAllByTestId('mail-review-item');
    const content = screen.getByTestId('mail-review-content');
    expect(within(content).queryAllByRole('button')).toHaveLength(0);
    expect(content.querySelectorAll('button, form, input, select, textarea, [role="button"]')).toHaveLength(0);
  });

  it('says so when no mail is kept, with what to do', async () => {
    vi.mocked(listMailReviews).mockResolvedValue([]);
    renderAt('/production/mail-review');
    const empty = await screen.findByTestId('mail-review-empty');
    expect(empty).toHaveTextContent('No mail is waiting for review.');
    expect(empty).toHaveTextContent('ask PageDNA or the sender to send it again');
    expect(screen.queryByTestId('mail-review-list')).toBeNull();
  });

  it('says what is wrong and what to do when the list cannot be read', async () => {
    vi.mocked(listMailReviews).mockRejectedValue(new ApiError(409, 'no PageDNA inbound bucket configured'));
    renderAt('/production/mail-review');
    const error = await screen.findByTestId('mail-review-error');
    expect(error).toHaveAttribute('role', 'alert');
    // expectation changed: Clayton's word, 28 Dec 18:20
    // (was: the sentence carried the server's detail in brackets; now the page's own fixed sentence, no server detail)
    expect(error).toHaveTextContent("The mail review list could not be read: the shop's PageDNA mail store is not set up or cannot be reached. Tell the Teaky operator; nothing here can fix it.");
    expect(error).not.toHaveTextContent('no PageDNA inbound bucket configured');
    expect(error).toHaveTextContent('Tell the Teaky operator');
    expect(screen.queryByTestId('mail-review-list')).toBeNull();
  });

  it('says to try again when the server does not answer', async () => {
    vi.mocked(listMailReviews).mockRejectedValue(new TypeError('Failed to fetch'));
    renderAt('/production/mail-review');
    // expectation changed: Clayton's word, 28 Dec 18:20
    // (was: the sentence carried the browser's error "(Failed to fetch)"; now the page's own fixed sentence, no browser error)
    const error = await screen.findByTestId('mail-review-error');
    expect(error).toHaveTextContent('The mail review list could not be read. Try again in a minute; if it keeps failing, tell the Teaky operator.');
    expect(error).not.toHaveTextContent('Failed to fetch');
  });

  it("never shows a bucket name from the server's detail, on the list or on one mail", async () => {
    const bucket = 'teaky-prod-pagedna-inbound-123456789012';
    const detail = `An error occurred (AccessDenied) when calling the ListObjectsV2 operation on bucket ${bucket}: arn:aws:s3:::${bucket}/inbound/`;
    for (const status of [409, 500, 502, 503]) {
      vi.mocked(listMailReviews).mockRejectedValue(new ApiError(status, detail));
      const list = renderAt('/production/mail-review');
      await screen.findByTestId('mail-review-error');
      expect(document.body.textContent).not.toContain(bucket);
      expect(document.body.textContent).not.toContain('AccessDenied');
      expect(document.body.textContent).not.toContain('arn:aws');
      list.unmount();
      vi.mocked(getMailReview).mockRejectedValue(new ApiError(status, detail));
      const one = renderAt('/production/mail-review/msg-b.json');
      await screen.findByTestId('mail-review-error');
      expect(document.body.textContent).not.toContain(bucket);
      expect(document.body.textContent).not.toContain('AccessDenied');
      expect(document.body.textContent).not.toContain('arn:aws');
      one.unmount();
    }
  });
});

describe('one mail for review', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setSession({ access_token: tokenWith(['order_desk']), token_type: 'bearer', expires_in: 900 });
  });
  afterEach(() => clearSession());

  it('shows the detail: attachments by name, the body as plain text', async () => {
    vi.mocked(getMailReview).mockResolvedValue(copyWith({}));
    renderAt('/production/mail-review/msg-b.json');
    const detail = await screen.findByTestId('mail-review-detail');
    expect(getMailReview).toHaveBeenCalledWith('msg-b.json');
    expect(within(detail).getByTestId('mail-review-subject')).toHaveTextContent('Re: business cards');
    expect(within(detail).getByTestId('mail-review-attachments')).toHaveTextContent('proof.pdf');
    expect(within(detail).getByTestId('mail-review-attachments')).toHaveTextContent('24 KB');
    expect(within(detail).getByTestId('mail-review-body')).toHaveTextContent('Hello, please print these.');
    expect(screen.getByTestId('mail-review-back')).toHaveAttribute('href', '/production/mail-review');
  });

  it('renders markup in the body as text, never as HTML', async () => {
    const body = '<script>window.__mailRan = true</script><b>bold</b><img src=x onerror="window.__mailRan=true">';
    vi.mocked(getMailReview).mockResolvedValue(copyWith({ body_text: body }));
    renderAt('/production/mail-review/msg-b.json');
    const shown = await screen.findByTestId('mail-review-body');
    expect(shown.textContent).toBe(body);
    expect(shown.querySelector('script')).toBeNull();
    expect(shown.querySelector('b')).toBeNull();
    expect(shown.querySelector('img')).toBeNull();
    expect(shown.children).toHaveLength(0);
    expect((window as unknown as { __mailRan?: boolean }).__mailRan).toBeUndefined();
  });

  it('says why a withheld body is not shown, and shows no body', async () => {
    vi.mocked(getMailReview).mockResolvedValue(copyWith({ subject: '', body_text: null, body_withheld_because: ['a billing block', 'a card number'] }));
    renderAt('/production/mail-review/msg-b.json');
    const withheld = await screen.findByTestId('mail-review-body-withheld');
    expect(withheld).toHaveTextContent('Held back: it looked like it carried payment details (it showed a billing block, a card number).');
    expect(screen.queryByTestId('mail-review-body')).toBeNull();
    expect(screen.getByTestId('mail-review-subject')).toHaveTextContent('(subject held back)');
  });

  // expectation changed: Clayton's word, 28 Dec 18:20 (part of the replaced
  // "no way to make an order and no delete" test: the same check on the detail)
  it('has no button and no form in its own content, on one mail', async () => {
    vi.mocked(getMailReview).mockResolvedValue(copyWith({}));
    renderAt('/production/mail-review/msg-b.json');
    await screen.findByTestId('mail-review-detail');
    const content = screen.getByTestId('mail-review-content');
    expect(within(content).queryAllByRole('button')).toHaveLength(0);
    expect(content.querySelectorAll('button, form, input, select, textarea, [role="button"]')).toHaveLength(0);
  });

  it('says the mail is gone when the copy is no longer there', async () => {
    vi.mocked(getMailReview).mockRejectedValue(new ApiError(404, 'No such review copy.'));
    renderAt('/production/mail-review/msg-gone.json');
    expect(await screen.findByTestId('mail-review-error')).toHaveTextContent('This mail is no longer here: it was deleted after 7 days, or it belongs to another shop.');
  });
});

describe('the intake:pull gate', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => clearSession());

  for (const roles of [['floor_worker'], ['shadow_reader'], ['sales_rep'], ['portal_admin']]) {
    it(`hides the page and fetches nothing for ${roles[0]}`, async () => {
      setSession({ access_token: tokenWith(roles), token_type: 'bearer', expires_in: 900 });
      vi.mocked(listMailReviews).mockResolvedValue(items);
      renderAt('/production/mail-review');
      await waitFor(() => expect(screen.queryByTestId('shell-loading')).toBeNull());
      expect(listMailReviews).not.toHaveBeenCalled();
      expect(getMailReview).not.toHaveBeenCalled();
      expect(screen.queryByTestId('mail-review-list')).toBeNull();
      expect(screen.queryByTestId('mail-review-notice')).toBeNull();
      if (roles[0] !== 'floor_worker') expect(screen.getByTestId('mail-review-refused')).toBeInTheDocument();
    });
  }

  it('hides the nav link from a sign-in without intake:pull and shows it to one with it', () => {
    setSession({ access_token: tokenWith(['sales_rep']), token_type: 'bearer', expires_in: 900 });
    const { unmount } = render(<MemoryRouter><ProductionLayout readOnly={false}><div /></ProductionLayout></MemoryRouter>);
    const nav = screen.getByRole('navigation', { name: 'Production' });
    expect(within(nav).queryByRole('link', { name: 'Mail review' })).toBeNull();
    unmount();
    for (const roles of [['printer_admin'], ['order_desk'], ['super_admin']]) {
      setSession({ access_token: tokenWith(roles), token_type: 'bearer', expires_in: 900 });
      const view = render(<MemoryRouter><ProductionLayout readOnly={false}><div /></ProductionLayout></MemoryRouter>);
      expect(within(screen.getByRole('navigation', { name: 'Production' })).getByRole('link', { name: 'Mail review' })).toHaveAttribute('href', '/production/mail-review');
      view.unmount();
    }
  });

  it('hides the nav link from the read-only shadow reader', () => {
    setSession({ access_token: tokenWith(['shadow_reader']), token_type: 'bearer', expires_in: 900 });
    render(<MemoryRouter><ProductionLayout><div /></ProductionLayout></MemoryRouter>);
    expect(within(screen.getByRole('navigation', { name: 'Production' })).queryByRole('link', { name: 'Mail review' })).toBeNull();
  });
});
