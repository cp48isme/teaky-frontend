import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { clearSession, setSession } from '../../../api/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminPage, { APPLIED_LINE, PROPOSED_LINE, SINGLE_LEAD } from '../AdminPage';
import type { AdminMember, AdminProposal, AdminSettings } from '../../../types/adminSurface';

/** One-admin mode (ruling 30 Nov 2026 night): when the server says the person
 * is this shop's only active admin (`admin_mode: single`), the form under the
 * row keeps its reason and its button reads "<act> — confirm"; the request
 * carries `confirm_single: true`; the row then says the act was applied and
 * recorded. In `dual` — or when an older server sends no mode — nothing
 * changes: Propose, and another admin approves. */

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

function approved(): AdminProposal {
  return {
    id: 'p-1', organization_id: 'o1', kind: 'deactivate_member', target_kind: 'member', target_id: OTHER,
    reason: 'left the company', note: '', new_role: null,
    facts: { captured_at: '2026-11-30T11:00:00Z', target_kind: 'member', target_id: OTHER, member: { user_id: OTHER, email: 'other@shop.test', display_name: 'Other Person', roles: ['sales_rep'], is_active: true, last_sign_in_at: null, open_sessions: 0 }, invitation: null, new_role: null },
    status: 'approved', proposed_by: ME, proposed_at: '2026-11-30T11:00:00Z', decided_by: ME, decided_at: '2026-11-30T11:00:00Z', decision_note: '',
    result: { kind: 'deactivate_member', target_id: OTHER, applied_at: '2026-11-30T11:00:00Z', sessions_revoked: 0, roles_removed: 0, role_before: [], role_after: [], invitation_id: null },
    failure: '',
  };
}

const api = {
  proposeAdminAction: vi.fn(),
  listAdminProposals: vi.fn(() => Promise.resolve([] as AdminProposal[])),
  getAdminSettings: vi.fn(),
};
vi.mock('../../../api/adminSurface', () => ({
  listAdminMembers: () => Promise.resolve(members),
  getAdminSettings: () => api.getAdminSettings(),
  updateAdminSettings: (body: AdminSettings) => Promise.resolve(body),
  listAdminProposals: () => api.listAdminProposals(),
  proposeAdminAction: (...a: unknown[]) => api.proposeAdminAction(...(a as [])),
  approveAdminProposal: vi.fn(),
  declineAdminProposal: vi.fn(),
}));
vi.mock('../../../api/team', () => ({
  listInvitations: () => Promise.resolve([]),
  clearExpiredInvitation: vi.fn(),
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/settings/admin']}>
      <AdminPage />
    </MemoryRouter>,
  );
}

async function openDeactivate() {
  await userEvent.click(within(await screen.findByTestId(`member-${OTHER}`)).getByRole('button', { name: 'Deactivate' }));
  return screen.getByTestId('propose-form-row');
}

describe('one-admin mode (ruling 30 Nov 2026 night)', () => {
  beforeEach(() => {
    clearSession();
    setSession({ access_token: token(['printer_admin']), token_type: 'bearer', expires_in: 900 });
    api.proposeAdminAction.mockReset().mockResolvedValue(approved());
    api.listAdminProposals.mockReset().mockResolvedValue([]);
    api.getAdminSettings.mockReset();
  });

  it('single: the button names the act with "— confirm", the lead says it applies at once, the reason stays required', async () => {
    api.getAdminSettings.mockResolvedValue({ require_second_approver_floor: false, require_second_approver_admin: false, admin_mode: 'single' });
    renderPage();
    const row = await openDeactivate();
    const button = within(row).getByTestId('propose-submit');
    expect(button).toHaveTextContent('Deactivate — confirm');
    expect(within(row).getByTestId('propose-lead')).toHaveTextContent(SINGLE_LEAD);
    expect(button).toBeDisabled();
    await userEvent.type(within(row).getByLabelText('Reason'), 'le');
    expect(button).toBeDisabled();
    await userEvent.type(within(row).getByLabelText('Reason'), 'ft');
    expect(button).toBeEnabled();
  });

  it('single: confirming sends confirm_single with the reason, and the row says the act was applied and recorded', async () => {
    api.getAdminSettings.mockResolvedValue({ require_second_approver_floor: false, require_second_approver_admin: false, admin_mode: 'single' });
    api.listAdminProposals.mockResolvedValueOnce([]).mockResolvedValue([approved()]);
    renderPage();
    const row = await openDeactivate();
    await userEvent.type(within(row).getByLabelText('Reason'), 'left the company');
    await userEvent.click(within(row).getByTestId('propose-submit'));
    await waitFor(() => expect(api.proposeAdminAction).toHaveBeenCalledTimes(1));
    expect(api.proposeAdminAction).toHaveBeenCalledWith({
      kind: 'deactivate_member', target_kind: 'member', target_id: OTHER, reason: 'left the company', confirm_single: true,
    });
    await waitFor(() => expect(screen.queryByTestId('propose-form-row')).not.toBeInTheDocument());
    expect(within(screen.getByTestId(`member-${OTHER}`)).getByTestId(`proposed-${OTHER}`)).toHaveTextContent(APPLIED_LINE);
    // The ledger row is already decided: it lists under Decided, by me.
    expect(await screen.findByTestId('decided-p-1')).toHaveTextContent('Deactivate — approved');
    expect(screen.getByTestId('decided-p-1')).toHaveTextContent('by Me Admin');
  });

  it('single: a refusal (a second admin appeared) stays beside the form in the server\'s words; nothing is applied', async () => {
    api.getAdminSettings.mockResolvedValue({ require_second_approver_floor: false, require_second_approver_admin: false, admin_mode: 'single' });
    api.proposeAdminAction.mockRejectedValueOnce(new Error('a second admin exists; propose and let them approve (confirm_single is for the shop\'s only active admin)'));
    renderPage();
    const row = await openDeactivate();
    await userEvent.type(within(row).getByLabelText('Reason'), 'leaving');
    await userEvent.click(within(row).getByTestId('propose-submit'));
    expect(await within(screen.getByTestId('propose-form-row')).findByTestId('propose-error')).toHaveTextContent('a second admin exists');
    expect(screen.queryByTestId(`proposed-${OTHER}`)).not.toBeInTheDocument();
  });

  it('dual: Propose, no flag, the proposed line — as today', async () => {
    api.getAdminSettings.mockResolvedValue({ require_second_approver_floor: false, require_second_approver_admin: false, admin_mode: 'dual' });
    api.proposeAdminAction.mockResolvedValue({ ...approved(), status: 'proposed', decided_by: null, decided_at: null, result: null });
    renderPage();
    const row = await openDeactivate();
    expect(within(row).getByTestId('propose-submit')).toHaveTextContent('Propose');
    expect(within(row).getByTestId('propose-lead')).toHaveTextContent('Nothing happens until it is approved');
    await userEvent.type(within(row).getByLabelText('Reason'), 'left the company');
    await userEvent.click(within(row).getByTestId('propose-submit'));
    await waitFor(() => expect(api.proposeAdminAction).toHaveBeenCalledTimes(1));
    expect(api.proposeAdminAction.mock.calls[0][0]).not.toHaveProperty('confirm_single');
    await waitFor(() => expect(within(screen.getByTestId(`member-${OTHER}`)).getByTestId(`proposed-${OTHER}`)).toHaveTextContent(PROPOSED_LINE));
  });

  it('an older server with no admin_mode reads as dual', async () => {
    api.getAdminSettings.mockResolvedValue({ require_second_approver_floor: false, require_second_approver_admin: false });
    renderPage();
    const row = await openDeactivate();
    expect(within(row).getByTestId('propose-submit')).toHaveTextContent('Propose');
    expect(within(row).getByTestId('propose-lead')).not.toHaveTextContent(SINGLE_LEAD);
  });
});
