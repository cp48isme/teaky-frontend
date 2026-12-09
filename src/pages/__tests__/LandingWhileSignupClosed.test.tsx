import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import LandingPage from '../LandingPage';

/** The landing page while sign-up is closed (fe #130; dispatch 27 Nov 2026
 * evening, B; copy approved 28 Nov with four changes): the doors are Sign in
 * and Request access (→ /contact); the six cards name only what runs today;
 * nothing on the page names a free trial, Printavo, shopVOX, QuickBooks sync,
 * AI agents, dashboards, or a customer by name. */

vi.mock('../../hooks/usePostLoginRedirect', () => ({ usePostLoginRedirect: () => vi.fn() }));
vi.mock('../../api/client', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api/client')>()), isAuthenticated: () => false }));

function mount() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <LandingPage />
    </MemoryRouter>,
  );
}

describe('the landing page while sign-up is closed', () => {
  it('offers Sign in and Request access, and no sign-up door', () => {
    mount();
    const access = screen.getAllByRole('link', { name: 'Request access' });
    expect(access.length).toBe(3); // header bar, hero, closing section
    for (const link of access) expect(link).toHaveAttribute('href', '/contact');
    const signIn = screen.getAllByRole('link', { name: /^sign in$/i });
    expect(signIn.length).toBe(3);
    for (const link of signIn) expect(link).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link', { name: /register|free|get started|start/i })).toBeNull();
    expect(screen.getByRole('link', { name: 'See what runs' })).toHaveAttribute('href', '#features');
  });

  it('says what runs today, in the approved words, and names nothing that is not live', () => {
    mount();
    const text = document.body.textContent ?? '';
    expect(screen.getByText('One floor, every channel')).toBeInTheDocument();
    expect(text).toContain('and every decision is on the record.');
    expect(text).toContain('What runs today');
    for (const title of ['Branded customer portals', 'Order intake from your channels', 'The production floor', 'DocketManager push', 'Proofs and files', 'Your whole team, in the loop']) {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    }
    expect(text).toContain("Orders from your customers' procurement systems and email arrive on their own and are read into one record, ready for the floor.");
    expect(text).toContain('and its DocketManager number is kept on the batch.');
    expect(text).toContain('Working with a shop that runs on Teaky?');
    expect(text).toContain('Access is by invitation while we work with our first shops.');
    for (const absent of [/free trial/i, /free account/i, /Printavo/, /shopVOX/, /QuickBooks/, /AI agents?/, /dashboards?/, /Single Source/, /daily use/, /weekly pull/, /comes back onto/, /Human · Agent/]) {
      expect(text).not.toMatch(absent);
    }
  });
});
