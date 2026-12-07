import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PortalDetailPage from '../PortalDetailPage';
import { PreviewProvider } from '../../context/PreviewContext';

// O7 (Clayton, 7 Dec 2026): "we should be able to turn off email
// notifications to customers. In fact they should default to off." Switched
// "by an admin with a reason", on and off alike (backend #413).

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

// Fable on fe #192: the control shows only to the roles the server takes
// (settings:manage: printer_admin, super_admin).
let roles: string[] = ['printer_admin'];
vi.mock('../../lib/roles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/roles')>()),
  canEditCompany: () => roles.includes('printer_admin') || roles.includes('super_admin'),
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
    roles = ['printer_admin'];
    setPortalCustomerEmail.mockReset();
    setPortalCustomerEmail.mockImplementation((_id: string, enabled: boolean) =>
      Promise.resolve({ ...portal, customer_email_enabled: enabled }),
    );
  });

  it('reads off when the portal says off, and is absent when a backend does not send it yet', async () => {
    portal = { ...base, customer_email_enabled: false };
    const { unmount } = renderPage();
    expect(await screen.findByTestId('customer-email-state')).toHaveTextContent('Off');
    expect(screen.getByText('Email customers about their orders')).toBeInTheDocument();
    expect(screen.getByTestId('customer-email-help')).toHaveTextContent(
      'The order confirmation and the proof-ready email. Invitations and password resets always go.',
    );
    unmount();
    portal = { ...base };
    renderPage();
    expect(await screen.findByText('Require PO')).toBeInTheDocument();
    expect(screen.queryByTestId('customer-email-state')).toBeNull();
    expect(screen.queryByText('Email customers about their orders')).toBeNull();
  });

  it('turning it on asks for a reason first and sends nothing until it has 3 characters', async () => {
    portal = { ...base, customer_email_enabled: false };
    renderPage();
    await userEvent.click(await screen.findByTestId('customer-email-open'));
    const send = screen.getByTestId('customer-email-send');
    expect(send).toHaveTextContent('Turn customer email on');
    expect(send).toBeDisabled();
    expect(screen.getByTestId('customer-email-why')).toHaveTextContent('Add a short reason (3 characters or more).');
    await userEvent.type(screen.getByLabelText('Reason'), '  ab ');
    expect(send).toBeDisabled();
    expect(setPortalCustomerEmail).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText('Reason'));
    await userEvent.type(screen.getByLabelText('Reason'), ' Hotel launched ');
    expect(send).toBeEnabled();
    await userEvent.click(send);
    expect(setPortalCustomerEmail).toHaveBeenCalledWith('portal-1', true, 'Hotel launched');
    await waitFor(() => expect(screen.getByTestId('customer-email-state')).toHaveTextContent('On'));
    expect(screen.queryByTestId('customer-email-form')).toBeNull();
  });

  it('turning it off takes a reason too and sends false', async () => {
    portal = { ...base, customer_email_enabled: true };
    renderPage();
    expect(await screen.findByTestId('customer-email-state')).toHaveTextContent('On');
    await userEvent.click(screen.getByTestId('customer-email-open'));
    expect(screen.getByTestId('customer-email-send')).toHaveTextContent('Turn customer email off');
    await userEvent.type(screen.getByLabelText('Reason'), 'Hotel paused');
    await userEvent.click(screen.getByTestId('customer-email-send'));
    expect(setPortalCustomerEmail).toHaveBeenCalledWith('portal-1', false, 'Hotel paused');
    await waitFor(() => expect(screen.getByTestId('customer-email-state')).toHaveTextContent('Off'));
  });

  it('a store_creator sees the state and no control (the server refuses them)', async () => {
    roles = ['store_creator'];
    portal = { ...base, customer_email_enabled: false };
    renderPage();
    expect(await screen.findByTestId('customer-email-state')).toHaveTextContent('Off');
    expect(screen.queryByTestId('customer-email-open')).toBeNull();
    expect(screen.queryByTestId('customer-email-form')).toBeNull();
    expect(screen.queryByText('Turn on…')).toBeNull();
  });
});
