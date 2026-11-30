import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { clearSession, setSession } from '../../../api/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminPage, { PROPOSED_LINE } from '../AdminPage';
import type { AdminMember, AdminProposal, AdminSettings } from '../../../types/adminSurface';

/** Walk 30 Nov 2026, item 1: Deactivate, Change role and Remove seemed to do
 * nothing — the proposal form opened at the foot of the page, below three
 * sections. Now it opens in the table, under the row whose button was pressed;
 * a proposal that went through says so beside the row's buttons; and the
 * page says invitations are sent from the Team tab. */

const ME = 'u-me';
const OTHER = 'u-other';

function token(roles: string[], sub = ME): string {
  const payload = btoa(JSON.stringify({ sub, roles, org: 'o1' })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

const members: AdminMember[] = [
  { user_id: ME, email: 'me@shop.test', display_name: 'Me Admin', roles: ['printer_admin'], portal_assignments: [], reports_to: null, assigned_at: '2026-11-01T00:00:00Z', is_active: true, last_sign_in_at: '2026-11-19T10:00:00Z', open_sessions: 1 },
  { user_id: OTHER, email: 'other@shop.test', display_name: 'Other Person', roles: ['sales_rep'], portal_assignments: [], reports_to: null, assigned_at: '2026-11-02T00:00:00Z', is_active: true, last_sign_in_at: null, open_sessions: 0 },
];
const invitations = [
  { id: 'inv-1', organization_id: 'o1', invited_email: 'pending@shop.test', invited_by: ME, role: 'sales_rep', portal_ids: [], expires_at: '2099-01-01T00:00:00Z', accepted_at: null, revoked_at: null, created_at: '2026-11-19T00:00:00Z', updated_at: '2026-11-19T00:00:00Z' },
];
const settings: AdminSettings = { require_second_approver_floor: false, require_second_approver_admin: false };

function proposal(): AdminProposal {
  return {
    id: 'p-1', organization_id: 'o1', kind: 'deactivate_member', target_kind: 'member', target_id: OTHER,
    reason: 'left the company', note: '', new_role: null,
    facts: { captured_at: '2026-11-19T11:00:00Z', target_kind: 'member', target_id: OTHER, member: { user_id: OTHER, email: 'other@shop.test', display_name: 'Other Person', roles: ['sales_rep'], is_active: true, last_sign_in_at: null, open_sessions: 0 }, invitation: null, new_role: null },
    status: 'proposed', proposed_by: ME, proposed_at: '2026-11-19T11:00:00Z', decided_by: null, decided_at: null, decision_note: '', result: null, failure: '',
  };
}

const api = {
  proposeAdminAction: vi.fn(),
  listAdminProposals: vi.fn(() => Promise.resolve([] as AdminProposal[])),
};
vi.mock('../../../api/adminSurface', () => ({
  listAdminMembers: () => Promise.resolve(members),
  getAdminSettings: () => Promise.resolve(settings),
  updateAdminSettings: (body: AdminSettings) => Promise.resolve(body),
  listAdminProposals: () => api.listAdminProposals(),
  proposeAdminAction: (...a: unknown[]) => api.proposeAdminAction(...(a as [])),
  approveAdminProposal: vi.fn(),
  declineAdminProposal: vi.fn(),
}));
vi.mock('../../../api/team', () => ({
  listInvitations: () => Promise.resolve(invitations),
  clearExpiredInvitation: vi.fn(),
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/settings/admin']}>
      <AdminPage />
    </MemoryRouter>,
  );
}

describe('the proposal form opens under the row (walk 30 Nov 2026, item 1)', () => {
  beforeEach(() => {
    clearSession();
    setSession({ access_token: token(['printer_admin']), token_type: 'bearer', expires_in: 900 });
    api.proposeAdminAction.mockReset().mockResolvedValue(proposal());
    api.listAdminProposals.mockReset().mockResolvedValue([]);
  });

  it('Deactivate opens the form in the members table, right under that member', async () => {
    renderPage();
    await userEvent.click(within(await screen.findByTestId(`member-${OTHER}`)).getByRole('button', { name: 'Deactivate' }));
    const row = screen.getByTestId('propose-form-row');
    const table = screen.getByTestId('admin-members');
    expect(table).toContainElement(row);
    expect(within(row).getByTestId('propose-form')).toHaveTextContent('Deactivate: Other Person');
    // Right under the member's own row, not at the foot of the page.
    expect(screen.getByTestId(`member-${OTHER}`).nextElementSibling).toBe(row);
  });

  it('Change role and Remove open the same form in place; one form at a time', async () => {
    renderPage();
    const other = within(await screen.findByTestId(`member-${OTHER}`));
    await userEvent.click(other.getByRole('button', { name: 'Change role' }));
    expect(within(screen.getByTestId('propose-form-row')).getByLabelText('New role')).toBeInTheDocument();
    await userEvent.click(other.getByRole('button', { name: 'Remove' }));
    expect(screen.getAllByTestId('propose-form-row')).toHaveLength(1);
    expect(screen.getByTestId('propose-form')).toHaveTextContent('Remove from shop: Other Person');
  });

  it('a proposal that goes through says so beside the buttons, and the next open clears it', async () => {
    api.listAdminProposals.mockResolvedValueOnce([]).mockResolvedValue([proposal()]);
    renderPage();
    await userEvent.click(within(await screen.findByTestId(`member-${OTHER}`)).getByRole('button', { name: 'Deactivate' }));
    await userEvent.type(screen.getByLabelText('Reason'), 'left the company');
    await userEvent.click(screen.getByTestId('propose-submit'));
    await waitFor(() => expect(screen.queryByTestId('propose-form-row')).not.toBeInTheDocument());
    const line = within(screen.getByTestId(`member-${OTHER}`)).getByTestId(`proposed-${OTHER}`);
    expect(line).toHaveTextContent(PROPOSED_LINE);
    expect(await screen.findByTestId('proposal-p-1')).toBeInTheDocument();
    await userEvent.click(within(screen.getByTestId(`member-${OTHER}`)).getByRole('button', { name: 'Change role' }));
    expect(screen.queryByTestId(`proposed-${OTHER}`)).not.toBeInTheDocument();
  });

  it("a refusal stays beside the row's form, in the server's words", async () => {
    api.proposeAdminAction.mockRejectedValueOnce(new Error("the shop's last printer_admin cannot be removed, deactivated or demoted"));
    renderPage();
    await userEvent.click(within(await screen.findByTestId(`member-${OTHER}`)).getByRole('button', { name: 'Remove' }));
    await userEvent.type(screen.getByLabelText('Reason'), 'leaving');
    await userEvent.click(screen.getByTestId('propose-submit'));
    const row = screen.getByTestId('propose-form-row');
    expect(await within(row).findByTestId('propose-error')).toHaveTextContent('last printer_admin cannot be removed');
    expect(screen.getByTestId(`member-${OTHER}`).nextElementSibling).toBe(row);
    expect(screen.queryByTestId(`proposed-${OTHER}`)).not.toBeInTheDocument();
  });

  it('Resend on an invitation opens the form under that invitation; the page says invitations are sent from Team', async () => {
    renderPage();
    expect(await screen.findByTestId('invitations-live-in-team')).toHaveTextContent('Invitations are sent from the Team tab');
    await userEvent.click(within(screen.getByTestId('invitation-inv-1')).getByRole('button', { name: 'Resend' }));
    const row = screen.getByTestId('propose-form-row');
    expect(screen.getByTestId('admin-invitations')).toContainElement(row);
    expect(screen.getByTestId('invitation-inv-1').nextElementSibling).toBe(row);
  });
});
