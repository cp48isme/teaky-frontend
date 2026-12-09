import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import LandingPage from '../LandingPage';

/** Rev 48.1 walk (30 Nov 2026), item 7: the landing copy names no customer —
 * "your portals, your customers' procurement systems and email", "your MIS
 * (DocketManager today)"; the cards likewise. */

vi.mock('../../lib/roles', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/roles')>();
  return { ...actual, currentRoles: () => [], isSignedIn: () => false };
});

function mount() {
  render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>,
  );
  return document.body.textContent ?? '';
}

describe('the landing copy, generalised (rev 48.1 walk, item 7)', () => {
  it('names no customer in the hero or the cards', () => {
    const text = mount();
    expect(text).not.toContain('Taylor');
    expect(text).not.toContain('Inspire');
  });

  it('says where orders come from and where they go in general words', () => {
    const text = mount();
    expect(text).toContain(
      "Orders from every source — your portals, your customers' procurement systems and email — land in one place, where the people who run the floor check, batch and push them to the press and to your MIS (DocketManager today) with one confirmed decision each.",
    );
    expect(text).toContain("Orders from your customers' procurement systems and email arrive on their own and are read into one record, ready for the floor.");
    expect(text).toContain('A batch goes to your MIS (DocketManager today) as one job with its ticket and its files, and its DocketManager number is kept on the batch.');
    expect(screen.getByRole('heading', { name: 'DocketManager push' })).toBeInTheDocument();
  });
});
