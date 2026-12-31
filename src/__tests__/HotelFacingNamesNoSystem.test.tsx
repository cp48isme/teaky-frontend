import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import HelpPage from '../pages/HelpPage';
import hotelBuyer from '../content/help/hotel-buyer.md?raw';
import privacy from '../content/privacy.md?raw';
import terms from '../content/terms.md?raw';
import contact from '../content/contact.md?raw';

/** Clayton, 31 Dec 2026: "the hotel client should never see the name Docket
 * Manager anywhere." The hotel buyer's own manual page and the legal and
 * contact pages a buyer opens from the portal footer name no production
 * system (ruling 4 Nov 2026: a hotel sees Single Source RGI only). */
const SYSTEM_NAMES = /docket|snapforce|single source us/i;

describe('hotel-facing pages name no production system', () => {
  it.each([
    ['help/hotel-buyer.md', hotelBuyer],
    ['privacy.md', privacy],
    ['terms.md', terms],
    ['contact.md', contact],
  ])('%s names no system', (_name, source) => {
    expect(source).not.toMatch(SYSTEM_NAMES);
  });

  it('/help/hotel-buyer, as rendered, names no system', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/help/hotel-buyer']}>
        <Routes>
          <Route path="/help/:slug" element={<HelpPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(container.textContent ?? '').not.toMatch(SYSTEM_NAMES);
  });
});
