import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PortalDetailPage from '../PortalDetailPage';
import { PreviewProvider } from '../../context/PreviewContext';

// O7 (Clayton, 7 Dec 2026): "we should be able to turn off email
// notifications to customers. In fact they should default to off."

const base = {
  id: 'portal-1',
  organization_id: 'org-1',
  name: 'The Raphael',
  slug: 'raphael',
  type: 'client',
  status: 'active',
  lifecycle_status: 'active',
  created_via: 'manual',
  approval_workflow: 'none',
  brand_config: null,
  customer_classification: 'existing',
  revenue_share_rate: 0.1,
  self_registration: false,
  require_po: false,
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};
let portal: Record<string, unknown>;
const setPortalCustomerEmail = vi.fn();
vi.mock('../../api/portals', () => ({
  getPortal: vi.fn(() => Promise.resolve(portal)),
  listPortalInvitations: vi.fn(() => Promise.resolve([])),
  publishPortal: vi.fn(),
  invitePortalUser: vi.fn(),
  duplicatePortal: vi.fn(),
  updatePortal: vi.fn(),
  setPortalCustomerEmail: (...args: unknown[]) => setPortalCustomerEmail(...args),
}));

function renderPage() {
  return render(
    <PreviewProvider>
      <MemoryRouter initialEntries={['/portals/portal-1']}>
        <Routes>
          <Route path="/portals/:portalId" element={<PortalDetailPage />} />
        </Routes>
      </MemoryRouter>
    </PreviewProvider>,
  );
}

describe('PortalDetailPage — email customers about their orders', () => {
  beforeEach(() => {
    setPortalCustomerEmail.mockReset();
    setPortalCustomerEmail.mockImplementation((_id: string, enabled: boolean) =>
      Promise.resolve({ ...portal, customer_email_enabled: enabled }),
    );
  });

  it('reads off when the portal says off, and is absent when a backend does not send it yet', async () => {
    portal = { ...base, customer_email_enabled: false };
    const { unmount } = renderPage();
    expect(await screen.findByTestId('customer-email-enabled')).not.toBeChecked();
    expect(screen.getByLabelText('Email customers about their orders')).not.toBeChecked();
    expect(screen.getByTestId('customer-email-help')).toHaveTextContent(
      'The order confirmation and the proof-ready email. Invitations and password resets always go.',
    );
    unmount();
    portal = { ...base };
    renderPage();
    expect(await screen.findByText('Require PO')).toBeInTheDocument();
    expect(screen.queryByTestId('customer-email-enabled')).toBeNull();
    expect(screen.queryByText('Email customers about their orders')).toBeNull();
  });

  it('turning it on sends exactly that change and shows it on', async () => {
    portal = { ...base, customer_email_enabled: false };
    renderPage();
    await userEvent.click(await screen.findByTestId('customer-email-enabled'));
    expect(setPortalCustomerEmail).toHaveBeenCalledWith('portal-1', true);
    await waitFor(() => expect(screen.getByTestId('customer-email-enabled')).toBeChecked());
  });

  it('turning it off sends false', async () => {
    portal = { ...base, customer_email_enabled: true };
    renderPage();
    const box = await screen.findByTestId('customer-email-enabled');
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(setPortalCustomerEmail).toHaveBeenCalledWith('portal-1', false);
    await waitFor(() => expect(screen.getByTestId('customer-email-enabled')).not.toBeChecked());
  });
});
