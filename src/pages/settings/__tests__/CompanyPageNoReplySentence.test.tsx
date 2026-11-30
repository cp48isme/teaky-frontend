import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import CompanyProfilePage from '../CompanyProfilePage';

/** Rev 48.1 walk (30 Nov 2026), item 6: the Company page no longer says
 * "You can also reply to any Teaky email to have it changed." — a shop's
 * admin changes the name and the profile here, and nowhere else is offered. */

const profile = {
  id: 'p1', organization_id: 'o1', website_url: null, logo_url: null, industry: null, description: null, phone: null,
  address_line1: null, address_line2: null, location_city: null, location_state: null, location_country: null, postal_code: null,
  brand_colors: null, is_wizard_complete: true, created_at: '2026-11-19T00:00:00Z', updated_at: '2026-11-19T00:00:00Z',
};
vi.mock('../../../api/organizations', () => ({
  getMyOrganization: vi.fn(() => Promise.resolve({ id: 'o1', name: 'Single Source US', is_managed: false })),
  updateMyOrganization: vi.fn(),
}));
vi.mock('../../../api/companyProfiles', () => ({
  getCompanyProfileByOrg: vi.fn(() => Promise.resolve(profile)),
  updateCompanyProfile: vi.fn(),
  createCompanyProfile: vi.fn(),
}));
vi.mock('../../../api/uploads', () => ({ uploadFile: vi.fn() }));
vi.mock('../../../hooks/useOrganizationId', () => ({ useOrganizationId: () => 'o1' }));
vi.mock('../../../lib/roles', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/roles')>();
  return { ...actual, currentRoles: () => ['printer_admin'] };
});

describe('the Company page (rev 48.1 walk, item 6)', () => {
  it('does not offer "reply to any Teaky email" as a way to change the profile', async () => {
    render(
      <MemoryRouter>
        <CompanyProfilePage />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: /^save$/i });
    expect(document.body.textContent).not.toContain('reply to any Teaky email');
  });
});
