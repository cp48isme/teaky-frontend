import { useState, useEffect } from 'react';
import ActionResult from '../../components/production/ActionResult';
import { Link } from 'react-router-dom';
import {
  clearExpiredInvitation,
  listMembers,
  inviteMember,
  listInvitations,
  revokeInvitation,
  updateMember,
} from '../../api/team';
import type { TeamMember, Invitation } from '../../types/team';
import { useAction } from '../../hooks/useAction';
import { roleLabel, STAFF_ROLE_GETS } from '../../lib/roles';
import Spinner from '../../components/ui/Spinner';
import { useShopTimezone } from '../../contexts/ShopTimezoneContext';
import { shopLocale } from '../../lib/shopTime';

// Role words come from the one shared map (walk C5, 26 Nov 2026).
/** M3 (usability read #6, 5 Dec 2026): what each role actually gets, the
 * same words its invitation email uses; there is no default role. */
export const ROLE_GETS: Record<string, string> = {
  store_creator: "Builds the shop's hotel ordering portals and their products, and sees the orders placed on them.",
  sales_rep: "Looks after the hotel customers: their orders and proofs, and orders placed for them.",
  sales_team_lead: "Leads the sales team: the hotel customers' orders and proofs, the team and the shop's reports.",
  billing_contact: 'Handles billing — invoices and payments — and can read the orders.',
  portal_admin: "Orders for one hotel on its portal and manages that portal's buyers.",
  sub_portal_admin: 'Orders for one part of a hotel on its portal.',
};

// S2 (Clayton, 6 Dec 2026): Floor, Desk and Admin first, each with its line.
Object.assign(ROLE_GETS, STAFF_ROLE_GETS);
const ROLE_OPTIONS = ['floor_worker', 'order_desk', 'printer_admin', 'store_creator', 'sales_rep', 'sales_team_lead', 'billing_contact', 'portal_admin', 'sub_portal_admin'].map((value) => ({ value, label: roleLabel(value) }));

export default function TeamPage() {
  const shopTimezone = useShopTimezone();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('');
  const [inviting, setInviting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      const [m, i] = await Promise.all([listMembers(), listInvitations()]);
      setMembers(m);
      setInvitations(i.filter((inv) => !inv.accepted_at && !inv.revoked_at));
    } catch {
      setError('Failed to load team data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    setError('');
    try {
      if (!inviteRole) return;
      await inviteMember({ email: inviteEmail, role: inviteRole });
      setInviteEmail('');
      await loadData();
    } catch {
      setError('Failed to send invitation');
    } finally {
      setInviting(false);
    }
  };

  const revoke = useAction('Invitation', (invId: string) => revokeInvitation(invId), {
    success: 'Invitation revoked',
  });
  // The refusal of a revoke is shown beside the Revoke that was pressed (dispatch 27 Nov 2026 evening, A).
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const handleRevoke = async (invId: string) => {
    setRevokingId(invId);
    const result = await revoke.run(invId);
    if (result === undefined) return;
    await loadData();
  };

  // Walk C6 (26 Nov 2026): an expired invitation needs no proposal — one click
  // clears it. The row stays, reading "Cleared", until the next load drops it.
  const clear = useAction('Invitation', (invId: string) => clearExpiredInvitation(invId), {
    success: 'Cleared',
  });
  const [clearingId, setClearingId] = useState<string | null>(null);
  const handleClear = async (invId: string) => {
    setClearingId(invId);
    const result = await clear.run(invId);
    if (result === undefined) return;
    setInvitations((prev) => prev.map((inv) => (inv.id === invId ? result : inv)));
  };

  // Cause 3 (30 Oct 2026): an invitation past its expiry is not pending — the
  // link in it no longer works — so it is listed apart, without a Revoke
  // button, instead of among the live ones.
  const now = Date.now();
  const isExpired = (inv: Invitation) => new Date(inv.expires_at).getTime() <= now;
  const pending = invitations.filter((inv) => !isExpired(inv));
  const expired = invitations.filter(isExpired);

  // Ruled 26 Nov 2026 (evening): the Team page edits what Settings → Admin does
  // not — the display name (and, by API, portals and reports_to). A role change
  // or a removal is a proposal with a reason on Settings → Admin; the direct
  // routes for those are closed, so nothing here sends a role.
  const handleSaveName = async (userId: string) => {
    try {
      await updateMember(userId, { display_name: editName.trim() });
      setEditingId(null);
      await loadData();
    } catch {
      setError('Failed to save the name');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner className="h-8 w-8 text-teak-dark" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {error && <ActionResult kind="refused">{error}</ActionResult>}

      {/* Invite Form */}
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="font-heading text-xl font-bold text-brand-dark">Invite Team Member</h2>
        <form onSubmit={handleInvite} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700">Email</label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              placeholder="colleague@company.com"
            />
          </div>
          <div className="w-48">
            <label className="block text-sm font-medium text-gray-700">Role</label>
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="" disabled>
                Choose a role…
              </option>
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            {inviteRole ? (
              <p className="mt-1 text-xs text-gray-600" data-testid="invite-role-gets">
                {ROLE_GETS[inviteRole]}
              </p>
            ) : null}
          </div>
          <button
            type="submit"
            disabled={inviting || !inviteRole}
            className="rounded-md bg-teak-dark px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teak disabled:opacity-50"
          >
            {inviting ? 'Sending...' : 'Send Invite'}
          </button>
        </form>
      </div>

      {/* Pending Invitations */}
      {pending.length > 0 && (
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h2 className="font-heading text-xl font-bold text-brand-dark">Pending Invitations</h2>
          <div className="mt-4 space-y-3">
            {pending.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between rounded-md border border-gray-100 bg-gray-50 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900">{inv.invited_email}</p>
                  <p className="text-xs text-gray-500">
                    Role: {roleLabel(inv.role)} &middot; Expires{' '}
                    {shopLocale(inv.expires_at, shopTimezone, 'date')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleRevoke(inv.id)}
                    className="text-sm text-red-600 hover:text-red-800"
                  >
                    Revoke
                  </button>
                  {revokingId === inv.id && revoke.error && (
                    <ActionResult kind="refused" compact testId="revoke-refusal">
                      {revoke.error}
                    </ActionResult>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Expired invitations: not pending, nothing to revoke */}
      {expired.length > 0 && (
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h2 className="font-heading text-xl font-bold text-brand-dark">Expired Invitations</h2>
          <p className="mt-1 text-sm text-gray-500">
            The link in each of these has stopped working. Clear it, and send a new invitation if the person still needs one.
          </p>
          <ul className="mt-4 space-y-3">
            {expired.map((inv) => (
              <li
                key={inv.id}
                className="flex items-center justify-between rounded-md border border-gray-100 bg-gray-50 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-gray-700">{inv.invited_email}</p>
                  <p className="text-xs text-gray-500">
                    Role: {roleLabel(inv.role)} &middot; Expired{' '}
                    {shopLocale(inv.expires_at, shopTimezone, 'date')}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700">Expired</span>
                  {inv.revoked_at ? (
                    <span className="text-sm text-gray-600" data-testid={`cleared-${inv.id}`}>Cleared</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleClear(inv.id)}
                      disabled={clear.pending}
                      className="text-sm text-gray-700 underline hover:text-gray-900 disabled:opacity-50"
                    >
                      Clear
                    </button>
                  )}
                  {clearingId === inv.id && clear.error && (
                    <ActionResult kind="refused" compact>
                      {clear.error}
                    </ActionResult>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Members Table */}
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="font-heading text-xl font-bold text-brand-dark">Team Members</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead>
              <tr>
                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-gray-500">
                  Name
                </th>
                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-gray-500">
                  Email
                </th>
                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-gray-500">
                  Role
                </th>
                <th className="px-4 py-2 text-left text-xs font-medium uppercase text-gray-500">
                  Portals
                </th>
                <th className="px-4 py-2 text-right text-xs font-medium uppercase text-gray-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {members.map((m) => (
                <tr key={m.user_id}>
                  <td className="px-4 py-3 text-sm text-gray-900">
                    {editingId === m.user_id ? (
                      <input
                        type="text"
                        value={editName}
                        maxLength={120}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Shown on invitations they send"
                        className="w-44 rounded border border-gray-300 px-2 py-1 text-sm"
                      />
                    ) : (
                      m.display_name || <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-900">{m.email}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className="inline-flex flex-wrap items-center gap-1">
                      {m.roles.map((r) => (
                        <span
                          key={r}
                          className="rounded-full bg-teak/10 px-2 py-0.5 text-xs font-medium text-teak-dark"
                        >
                          {roleLabel(r)}
                        </span>
                      ))}
                      {editingId === m.user_id && (
                        <Link
                          to="/settings/admin"
                          className="ml-1 text-xs text-teak-dark underline hover:text-teak"
                          data-testid={`change-role-in-admin-${m.user_id}`}
                        >
                          Change role on Settings → Admin
                        </Link>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">
                    {m.portal_assignments.length > 0
                      ? m.portal_assignments.map((a) => a.portal_name).join(', ')
                      : 'All'}
                  </td>
                  <td className="px-4 py-3 text-right text-sm">
                    {editingId === m.user_id ? (
                      <>
                        <button
                          onClick={() => handleSaveName(m.user_id)}
                          className="mr-3 text-teak-dark hover:text-teak"
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="mr-3 text-gray-500 hover:text-gray-700"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => {
                          setEditingId(m.user_id);
                          setEditName(m.display_name ?? '');
                        }}
                        className="mr-3 text-teak-dark hover:text-teak"
                        title="Edit the display name"
                      >
                        Edit
                      </button>
                    )}
                    {/* Walk of rev 46 (23 Nov 2026, t10 b): removing, deactivating or
                        changing a role is a proposal with a reason on the Admin page —
                        the direct Remove is gone. */}
                    <Link
                      to="/settings/admin"
                      className="text-teak-dark hover:text-teak"
                      title="Remove, deactivate or change the role — proposed with a reason on the Admin page"
                      data-testid={`manage-in-admin-${m.user_id}`}
                    >
                      Admin…
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
