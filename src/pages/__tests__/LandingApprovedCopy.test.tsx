import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import LandingPage from '../LandingPage';

/** The landing copy approved by Clayton on 30 Nov 2026 (rev 48 walk, item
 * 10), verbatim: the eyebrow, the two headings, the paragraph, the features
 * lead, the card order with the floor first and the portals card last in
 * its reworded form. Buttons and the closing section are fe #130's. */

vi.mock('../../hooks/usePostLoginRedirect', () => ({ usePostLoginRedirect: () => vi.fn() }));
vi.mock('../../api/client', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../api/client')>()), isAuthenticated: () => false }));

function mount() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <LandingPage />
    </MemoryRouter>,
  );
}

describe('the landing copy approved 30 Nov 2026', () => {
  it('says the hero verbatim', () => {
    mount();
    const text = document.body.textContent ?? '';
    expect(screen.getByText('One floor, every channel')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Vision, meet velocity.');
    expect(screen.getByRole('heading', { level: 2, name: 'Grow without the grind.' })).toBeInTheDocument();
    expect(text).toContain(
      'Teaky streamlines a commercial printer’s whole operation. Orders from every source — your portals, your customers’ procurement systems and email — land in one place, where the people who run the floor check, batch and push them to the press and to your MIS (DocketManager today) with one confirmed decision each. Production, shipping and the numbers are tracked in one system, and every decision is on the record.'.replace(/’/g, "'"),
    );
    expect(text).not.toContain('Print production, one place');
    expect(text).not.toContain('Built alongside');
  });

  it('leads the features with What runs today, the floor first and the portals last, reworded', () => {
    mount();
    expect(screen.getByText('What runs today')).toBeInTheDocument();
    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(['The production floor', 'Order intake from your channels', 'DocketManager push', 'Proofs and files', 'Your whole team, in the loop', 'Branded customer portals']);
    expect(document.body.textContent).toContain('Your customers already order through their own branded portals; those orders flow onto the same floor.');
    expect(document.body.textContent).not.toContain('A white-labelled ordering portal for each of your customers');
  });

  it('keeps the buttons and the closing section', () => {
    mount();
    expect(screen.getAllByRole('link', { name: 'Request access' }).length).toBe(3);
    expect(screen.getAllByRole('link', { name: /^sign in$/i }).length).toBe(3);
    expect(screen.getByRole('link', { name: 'See what runs' })).toHaveAttribute('href', '#features');
    expect(document.body.textContent).toContain('Working with a shop that runs on Teaky?');
  });
});
