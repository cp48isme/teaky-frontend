import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import ContentPage from '../ContentPage';
import ReportBugPage from '../ReportBugPage';
import SiteFooter from '../../components/layout/SiteFooter';
import AuthShell from '../../components/auth/AuthShell';

/** The footer on every page (t02): Privacy, Terms, Contact Teaky, Report a
 * bug; the content pages render the files; /contact carries Clayton's words
 * (Guardian 23 Dec 2026, 16:58 item 3) with no Draft label, and its address is
 * selectable text, once, not a mailto; a signed-out visitor is sent to sign in
 * before reporting. */

const CONTACT_WORDS = [
  'Contact Teaky',
  'Teaky support helps with Teaky itself: signing in, setting or resetting a password, an invitation that did not arrive, a page that does not work as it should, and requests for access.',
  'Write to hello@teakygrove.com. Say who you are, which company you work with, and what happened.',
  'Teaky is by invitation. To ask for access, write to the same address and say which company you are with.',
  'Questions about an order \u2014 its price, its proof, its delivery \u2014 go to the company that runs your ordering page.',
  'If you are signed in and something is broken, Report a bug at the foot of every page reaches us too.',
];

function renderContact() {
  return render(
    <MemoryRouter initialEntries={['/contact']}>
      <Routes>
        <Route path="/contact" element={<ContentPage page="contact" />} />
      </Routes>
    </MemoryRouter>,
  );
}

let authed = false;
vi.mock('../../api/client', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api/client')>()), isAuthenticated: () => authed }));

describe('the site footer and the content pages', () => {
  it('the footer carries the five links and sits in the auth shell', () => {
    render(
      <MemoryRouter>
        <AuthShell title="x"><div /></AuthShell>
      </MemoryRouter>,
    );
    const footer = screen.getByTestId('site-footer');
    expect(Array.from(footer.querySelectorAll('a')).map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Privacy', '/privacy'],
      ['Terms', '/terms'],
      ['Help', '/help'],
      ['Contact Teaky', '/contact'],
      ['Report a bug', '/report-a-bug'],
    ]);
  });

  it('the content pages render the files; contact has no Draft label and shows the address as text, no mailto', () => {
    render(
      <MemoryRouter initialEntries={['/contact']}>
        <Routes>
          <Route path="/contact" element={<ContentPage page="contact" />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('draft-label')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Contact Teaky');
    const code = screen.getByText('hello@teakygrove.com');
    expect(code.tagName).toBe('CODE');
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
  });

  it('/contact renders exactly the approved words, in order, and nothing else', () => {
    renderContact();
    const page = screen.getByRole('heading', { level: 1 }).parentElement!;
    expect(Array.from(page.children).map((el) => el.textContent)).toEqual(CONTACT_WORDS);
    expect(page.querySelector('strong')?.textContent).toBe('Report a bug');
  });

  it('/contact names the address exactly once, in code, with no link of any kind', () => {
    renderContact();
    expect(document.body.textContent!.split('hello@teakygrove.com')).toHaveLength(2);
    expect(screen.getAllByText('hello@teakygrove.com')).toHaveLength(1);
    expect(screen.getByText('hello@teakygrove.com').tagName).toBe('CODE');
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
    const page = screen.getByRole('heading', { level: 1 }).parentElement!;
    expect(page.querySelectorAll('a')).toHaveLength(0);
  });

  it('a signed-out visitor is sent to sign in before reporting; a signed-in one gets the form', () => {
    authed = false;
    const { unmount } = render(<MemoryRouter><ReportBugPage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?next=%2Freport-a-bug');
    expect(screen.queryByTestId('bug-report-form')).toBeNull();
    unmount();
    authed = true;
    render(<MemoryRouter><ReportBugPage /></MemoryRouter>);
    expect(screen.getByTestId('bug-report-form')).toBeTruthy();
    expect(screen.getByLabelText('What happened')).toBeTruthy();
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
    render(<MemoryRouter><SiteFooter /></MemoryRouter>);
  });
});
