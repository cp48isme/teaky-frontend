import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import RequiredHint from '../../components/ui/RequiredHint';
import ActionResult from '../../components/production/ActionResult';
import {
  approveAdminProposal,
  declineAdminProposal,
  getAdminSettings,
  listAdminMembers,
  listAdminProposals,
  proposeAdminAction,
  updateAdminSettings,
} from '../../api/adminSurface';
import { clearExpiredInvitation, listInvitations } from '../../api/team';
import type { AdminMember, AdminProposal, AdminProposalKind, AdminSettings } from '../../types/adminSurface';
import type { Invitation } from '../../types/team';
import { canAdministerShop, currentUserId, roleLabel } from '../../lib/roles';
import Spinner from '../../components/ui/Spinner';
import { useShopTimezone } from '../../contexts/ShopTimezoneContext';
import { shopLocale } from '../../lib/shopTime';

/** The shop admin surface (t03, ruled 19 Nov 2026): every act here is a
 * proposal — deactivate, reactivate, remove, change role, resend or revoke an
 * invitation — recorded with a reason and applied only when approved; never on
 * oneself; never on the shop's last printer_admin; the two second-approver
 * switches. printer_admin only; the shadow_reader never sees it.
 *
 * Walk C6 (26 Nov 2026): a refusal of a proposal is shown beside the Propose
 * button, where the person is looking — the page-top banner sat above two
 * tables and read as nothing — and the form stays until it succeeds. An
 * invitation past its expiry needs no proposal: it reads Expired and one
 * click clears it (POST /team/invitations/{id}/clear). */

const ROLE_OPTIONS = ['printer_admin', 'store_creator', 'sales_rep', 'sales_team_lead', 'billing_contact'].map((value) => ({ value, label: roleLabel(value) }));

/** Walk C5 (26 Nov 2026): an invitation past its expiry is not pending — its
 * link is dead and nobody accepted — so it renders as Expired with nothing to
 * resend or revoke. Walk C6: one click clears it (POST /team/invitations/{id}/clear). */
export function invitationExpired(inv: Pick<Invitation, 'expires_at'>, now: number = Date.now()): boolean {
  const t = Date.parse(inv.expires_at);
  return !Number.isNaN(t) && t <= now;
}

const KIND_LABEL: Record<AdminProposalKind, string> = {
  deactivate_member: 'Deactivate',
  reactivate_member: 'Reactivate',
  remove_member: 'Remove from shop',
  change_role: 'Change role',
  resend_invitation: 'Resend invitation',
  revoke_invitation: 'Revoke invitation',
};

/** What a row says once its proposal is in (walk 30 Nov 2026, item 1). */
export const PROPOSED_LINE = 'Proposed — waiting for a decision in the Proposals list below';

/** One-admin mode (ruling 30 Nov 2026 night): what a row says once the shop's
 * only admin confirmed the act — applied at once, the ledger row identical. */
export const APPLIED_LINE = 'Applied and recorded with your reason — the ledger row is in the Decided list below';

/** The lead sentence over the form in one-admin mode. */
export const SINGLE_LEAD = "You are this shop's only admin: this applies at once and is recorded with your reason. When a second admin joins, acts go back to propose-and-approve.";

const KIND_EFFECT: Record<AdminProposalKind, string> = {
  deactivate_member: 'keeps their rows, ends every session now and blocks sign-in until reactivated',
  reactivate_member: 'lets them sign in again with the roles they kept',
  remove_member: 'drops their roles on this shop only; their account and history stay',
  change_role: 'sets their role on this shop (at or below yours)',
  resend_invitation: 'sends a fresh invitation to the same address; the old link dies',
  revoke_invitation: 'ends the invitation; the link dies',
};

export interface PendingAct {
  kind: AdminProposalKind;
  targetKind: 'member' | 'invitation';
  targetId: string;
  label: string;
}

function fmt(iso: string | null | undefined, tz: string | null): string {
  if (!iso) return '—';
  return shopLocale(iso, tz, 'dateTime') || '—';
}


export default function AdminPage() {
  const admin = canAdministerShop();
  const me = currentUserId();
  const shopTimezone = useShopTimezone();
  const [members, setMembers] = useState<AdminMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [proposals, setProposals] = useState<AdminProposal[]>([]);
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [act, setAct] = useState<PendingAct | null>(null);
  const [reason, setReason] = useState('');
  const [newRole, setNewRole] = useState('sales_rep');
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  // The last refusal of the open form, shown beside Propose; cleared on success.
  const [proposeError, setProposeError] = useState('');
  // Walk 30 Nov 2026, item 1: a proposal that went through says so beside the
  // row's buttons (keyed by the target), where the click was.
  const [proposed, setProposed] = useState<Record<string, string>>({});
  // A decision's refusal, shown on its own proposal; keyed by proposal id.
  const [decideErrors, setDecideErrors] = useState<Record<string, string>>({});
  // Clear on an expired invitation: the row's refusal, keyed by invitation id.
  const [clearErrors, setClearErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const [m, i, p, s] = await Promise.all([
        listAdminMembers(),
        listInvitations(),
        listAdminProposals(),
        getAdminSettings(),
      ]);
      setMembers(m);
      setInvitations(i.filter((inv) => !inv.accepted_at && !inv.revoked_at));
      setProposals(p);
      setSettings(s);
      setError('');
    } catch {
      setError('Failed to load the admin surface');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (admin) void load();
    else setLoading(false);
  }, [admin, load]);

  // One-admin mode: the server says `single` when this person is the shop's
  // only active admin; absent (an older server) reads as dual.
  const single = settings?.admin_mode === 'single';
  const open = useMemo(() => proposals.filter((p) => p.status === 'proposed'), [proposals]);
  const decided = useMemo(() => proposals.filter((p) => p.status !== 'proposed'), [proposals]);
  const pendingInvitations = useMemo(() => invitations.filter((inv) => !invitationExpired(inv)), [invitations]);
  const expiredInvitations = useMemo(() => invitations.filter((inv) => invitationExpired(inv)), [invitations]);

  const openForm = (next: PendingAct) => {
    setAct(next);
    setProposeError('');
    setProposed((prev) => ({ ...prev, [next.targetId]: '' }));
  };

  const closeForm = () => {
    setAct(null);
    setReason('');
    setProposeError('');
  };

  const submit = async () => {
    if (!act || reason.trim().length < 3) return;
    setBusy(true);
    setProposeError('');
    try {
      await proposeAdminAction({
        kind: act.kind,
        target_kind: act.targetKind,
        target_id: act.targetId,
        reason: reason.trim(),
        ...(act.kind === 'change_role' ? { new_role: newRole } : {}),
        ...(single ? { confirm_single: true } : {}),
      });
      closeForm();
      setProposed((prev) => ({ ...prev, [act.targetId]: single ? APPLIED_LINE : PROPOSED_LINE }));
      await load();
    } catch (e) {
      // The server's own words (the 409's detail), beside the button; the form stays.
      setProposeError(e instanceof Error && e.message ? e.message : 'The proposal was refused');
    } finally {
      setBusy(false);
    }
  };

  const decide = async (proposal: AdminProposal, approve: boolean) => {
    setBusy(true);
    setDecideErrors((prev) => ({ ...prev, [proposal.id]: '' }));
    try {
      if (approve) await approveAdminProposal(proposal.id, notes[proposal.id] ?? '');
      else await declineAdminProposal(proposal.id, notes[proposal.id] ?? '');
      await load();
    } catch (e) {
      setDecideErrors((prev) => ({ ...prev, [proposal.id]: e instanceof Error && e.message ? e.message : 'The decision was refused' }));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const clearExpired = async (inv: Invitation) => {
    setBusy(true);
    setClearErrors((prev) => ({ ...prev, [inv.id]: '' }));
    try {
      const cleared = await clearExpiredInvitation(inv.id);
      // The row stays, reading Cleared, until the next load drops it.
      setInvitations((prev) => prev.map((row) => (row.id === inv.id ? cleared : row)));
    } catch (e) {
      setClearErrors((prev) => ({ ...prev, [inv.id]: e instanceof Error && e.message ? e.message : 'Not cleared' }));
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (key: keyof AdminSettings) => {
    if (!settings) return;
    setBusy(true);
    try {
      setSettings(await updateAdminSettings({ ...settings, [key]: !settings[key] }));
    } catch {
      setError('Failed to save the switches');
    } finally {
      setBusy(false);
    }
  };

  if (!admin) {
    return (
      <p className="text-sm text-gray-600" data-testid="admin-no-access">
        The admin surface is the shop owner's (printer admin). You can see the team on the Team tab.
      </p>
    );
  }
  if (loading) return <Spinner />;

  const who = (id: string | null) => {
    if (!id) return '—';
    const m = members.find((x) => x.user_id === id);
    return m ? m.display_name || m.email : id === me ? 'you' : 'a member';
  };

  // Walk 30 Nov 2026, item 1: the form opens in the table, right under the row
  // whose button was pressed — not at the foot of the page, where a click on
  // Deactivate, Change role or Remove seemed to do nothing.
  const proposeForm = act ? (
    <section className="rounded border border-gray-200 bg-gray-50 p-4" data-testid="propose-form" aria-label="Propose an admin act">
      <h3 className="text-sm font-semibold text-brand-dark">
        {KIND_LABEL[act.kind]}: {act.label}
      </h3>
      <p className="mt-1 text-xs text-gray-600" data-testid="propose-lead">
        {single ? `${SINGLE_LEAD} Confirming ${KIND_EFFECT[act.kind]}.` : `Nothing happens until it is approved. Approving ${KIND_EFFECT[act.kind]}.`}
      </p>
      {act.kind === 'change_role' && (
        <select aria-label="New role" className="mt-2 rounded border px-2 py-1 text-sm" value={newRole} onChange={(e) => setNewRole(e.target.value)}>
          {ROLE_OPTIONS.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
      )}
      <textarea
        aria-label="Reason"
        className="mt-2 w-full rounded border px-2 py-1 text-sm"
        rows={2}
        placeholder="Why (kept with the record)"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <div className="mt-2 flex gap-2">
        <button type="button" className="rounded bg-teak-dark px-3 py-1 text-sm text-white disabled:opacity-50" disabled={busy || reason.trim().length < 3} onClick={submit} data-testid="propose-submit">
          {single ? `${KIND_LABEL[act.kind]} — confirm` : 'Propose'}
        </button>
        <RequiredHint when={!busy && reason.trim().length < 3} testId="propose-hint">Add a reason (3 characters or more).</RequiredHint>
        <button type="button" className="rounded border px-3 py-1 text-sm" disabled={busy} onClick={closeForm}>
          Cancel
        </button>
        {proposeError && (
          <ActionResult kind="refused" compact testId="propose-error">
            {proposeError}
          </ActionResult>
        )}
      </div>
    </section>
  ) : null;

  return (
    <div className="space-y-8" data-testid="admin-page">
      <p className="text-sm text-gray-600" data-testid="admin-purpose">
        This page is where the shop's printer admin changes who is on the team — each change is proposed with a reason and takes effect when approved.
      </p>
      {error && <ActionResult kind="refused">{error}</ActionResult>}

      <section>
        <h2 className="font-heading text-lg font-semibold text-brand-dark">Second approver</h2>
        <p className="mt-1 text-sm text-gray-600">
          With a switch on, the person who proposes an act cannot be the one who approves it. Both are off unless you turn them on.
        </p>
        {settings && (
          <div className="mt-3 flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.require_second_approver_floor}
                disabled={busy}
                onChange={() => toggle('require_second_approver_floor')}
                aria-label="Require a second approver on the floor"
              />
              Floor acts (void, push alone, short run, mark done)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.require_second_approver_admin}
                disabled={busy}
                onChange={() => toggle('require_second_approver_admin')}
                aria-label="Require a second approver on admin acts"
              />
              Admin acts (deactivate, remove, role changes, invitations)
            </label>
          </div>
        )}
      </section>

      <section>
        <h2 className="font-heading text-lg font-semibold text-brand-dark">Members</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-sm" data-testid="admin-members">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Roles</th>
                <th className="py-2 pr-4">Active</th>
                <th className="py-2 pr-4">Last sign-in</th>
                <th className="py-2 pr-4">Sessions</th>
                <th className="py-2 pr-4" />
              </tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const self = m.user_id === me;
                return (
                  <Fragment key={m.user_id}>
                  <tr className="border-t border-gray-100" data-testid={`member-${m.user_id}`}>
                    <td className="py-2 pr-4">{m.display_name || '—'}{self ? ' (you)' : ''}</td>
                    <td className="py-2 pr-4">{m.email}</td>
                    <td className="py-2 pr-4">
                      <span data-testid="member-roles">{m.roles.map(roleLabel).join(', ')}</span>
                      {m.roles.length > 0 && (
                        <span className="ml-2 text-xs text-gray-400" title="The role's code, as the server's refusals name it">{m.roles.join(', ')}</span>
                      )}
                    </td>
                    <td className="py-2 pr-4">{m.is_active ? 'Yes' : 'Deactivated'}</td>
                    <td className="py-2 pr-4">{fmt(m.last_sign_in_at, shopTimezone)}</td>
                    <td className="py-2 pr-4 tabular-nums">{m.open_sessions}</td>
                    <td className="py-2 pr-4">
                      {self ? (
                        <span className="text-xs text-gray-500" data-testid="never-on-oneself">never on yourself</span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {m.is_active ? (
                            <button type="button" className="text-xs text-red-700 underline" onClick={() => openForm({ kind: 'deactivate_member', targetKind: 'member', targetId: m.user_id, label: m.display_name || m.email })}>
                              Deactivate
                            </button>
                          ) : (
                            <button type="button" className="text-xs text-teak-dark underline" onClick={() => openForm({ kind: 'reactivate_member', targetKind: 'member', targetId: m.user_id, label: m.display_name || m.email })}>
                              Reactivate
                            </button>
                          )}
                          <button type="button" className="text-xs text-gray-700 underline" onClick={() => openForm({ kind: 'change_role', targetKind: 'member', targetId: m.user_id, label: m.display_name || m.email })}>
                            Change role
                          </button>
                          <button type="button" className="text-xs text-red-700 underline" onClick={() => openForm({ kind: 'remove_member', targetKind: 'member', targetId: m.user_id, label: m.display_name || m.email })}>
                            Remove
                          </button>
                          {proposed[m.user_id] ? (
                            <ActionResult kind="done" compact testId={`proposed-${m.user_id}`}>
                              {proposed[m.user_id]}
                            </ActionResult>
                          ) : null}
                        </div>
                      )}
                    </td>
                  </tr>
                  {act && act.targetKind === 'member' && act.targetId === m.user_id ? (
                    <tr data-testid="propose-form-row">
                      <td colSpan={7} className="py-2">{proposeForm}</td>
                    </tr>
                  ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="font-heading text-lg font-semibold text-brand-dark">Pending invitations</h2>
        <p className="mt-1 text-sm text-gray-600" data-testid="invitations-live-in-team">
          Invitations are sent from the Team tab. Here a pending one is resent or revoked (each a proposal); an expired one is cleared below.
        </p>
        {pendingInvitations.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500">None pending.</p>
        ) : (
          <table className="mt-3 min-w-full text-sm" data-testid="admin-invitations">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Sent</th>
                <th className="py-2 pr-4">Expires</th>
                <th className="py-2 pr-4" />
              </tr>
            </thead>
            <tbody>
              {pendingInvitations.map((inv) => (
                <Fragment key={inv.id}>
                <tr className="border-t border-gray-100" data-testid={`invitation-${inv.id}`} data-state="pending">
                  <td className="py-2 pr-4">{inv.invited_email}</td>
                  <td className="py-2 pr-4">{roleLabel(inv.role)}</td>
                  <td className="py-2 pr-4">{fmt(inv.created_at, shopTimezone)}</td>
                  <td className="py-2 pr-4">{fmt(inv.expires_at, shopTimezone)}</td>
                  <td className="py-2 pr-4">
                    <div className="flex gap-2">
                      <button type="button" className="text-xs text-teak-dark underline" onClick={() => openForm({ kind: 'resend_invitation', targetKind: 'invitation', targetId: inv.id, label: inv.invited_email })}>
                        Resend
                      </button>
                      <button type="button" className="text-xs text-red-700 underline" onClick={() => openForm({ kind: 'revoke_invitation', targetKind: 'invitation', targetId: inv.id, label: inv.invited_email })}>
                        Revoke
                      </button>
                      {proposed[inv.id] ? (
                        <ActionResult kind="done" compact testId={`proposed-${inv.id}`}>
                          {proposed[inv.id]}
                        </ActionResult>
                      ) : null}
                    </div>
                  </td>
                </tr>
                {act && act.targetKind === 'invitation' && act.targetId === inv.id ? (
                  <tr data-testid="propose-form-row">
                    <td colSpan={5} className="py-2">{proposeForm}</td>
                  </tr>
                ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {expiredInvitations.length > 0 && (
        <section data-testid="admin-expired-invitations">
          <h2 className="font-heading text-lg font-semibold text-brand-dark">Expired invitations</h2>
          <p className="mt-1 text-sm text-gray-600">
            The link in each of these stopped working on the date shown and nobody accepted it, so there is nothing to resend or revoke. Clear takes it off this list (one click, no proposal). If the person still needs access, send a fresh invitation from the Team tab.
          </p>
          <table className="mt-3 min-w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Sent</th>
                <th className="py-2 pr-4">Expired</th>
                <th className="py-2 pr-4">State</th>
              </tr>
            </thead>
            <tbody>
              {expiredInvitations.map((inv) => (
                <tr key={inv.id} className="border-t border-gray-100 text-gray-600" data-testid={`invitation-${inv.id}`} data-state="expired">
                  <td className="py-2 pr-4">{inv.invited_email}</td>
                  <td className="py-2 pr-4">{roleLabel(inv.role)}</td>
                  <td className="py-2 pr-4">{fmt(inv.created_at, shopTimezone)}</td>
                  <td className="py-2 pr-4">{fmt(inv.expires_at, shopTimezone)}</td>
                  <td className="py-2 pr-4">
                    {inv.revoked_at ? (
                      <span className="text-xs text-gray-600" data-testid={`cleared-${inv.id}`}>Cleared</span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700">Expired</span>
                        <button type="button" className="text-xs text-gray-700 underline" disabled={busy} onClick={() => clearExpired(inv)}>
                          Clear
                        </button>
                        {clearErrors[inv.id] && (
                          <ActionResult kind="refused" compact>
                            {clearErrors[inv.id]}
                          </ActionResult>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section>
        <h2 className="font-heading text-lg font-semibold text-brand-dark">Proposals</h2>
        {open.length === 0 && <p className="mt-2 text-sm text-gray-500" data-testid="no-open">Nothing waiting for a decision.</p>}
        <ul className="mt-3 space-y-3" data-testid="admin-ledger">
          {open.map((p) => {
            const mine = p.proposed_by === me;
            const target = p.facts.member ? p.facts.member.display_name || p.facts.member.email : p.facts.invitation?.invited_email ?? p.target_id;
            return (
              <li key={p.id} className="rounded border border-gray-200 p-3 text-sm" data-testid={`proposal-${p.id}`}>
                <div className="font-medium">
                  {KIND_LABEL[p.kind]}: {target}
                  {p.new_role ? ` → ${roleLabel(p.new_role)}` : ''}
                </div>
                <div className="text-xs text-gray-600">
                  Proposed by {who(p.proposed_by)} on {fmt(p.proposed_at, shopTimezone)} — "{p.reason}"
                </div>
                {p.facts.member && (
                  <div className="text-xs text-gray-500">
                    At the time: {p.facts.member.roles.map(roleLabel).join(', ')};{p.facts.member.is_active ? 'active' : 'deactivated'}; last sign-in {fmt(p.facts.member.last_sign_in_at, shopTimezone)}; {p.facts.member.open_sessions} open session(s)
                  </div>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input aria-label="Decision note" className="rounded border px-2 py-1 text-xs" placeholder="note (optional)" value={notes[p.id] ?? ''} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} />
                  <button type="button" className="rounded bg-teak-dark px-3 py-1 text-xs text-white disabled:opacity-50" disabled={busy} onClick={() => decide(p, true)} data-testid="approve">
                    Approve
                  </button>
                  <button type="button" className="rounded border px-3 py-1 text-xs" disabled={busy} onClick={() => decide(p, false)} data-testid="decline">
                    {mine && settings?.require_second_approver_admin ? 'Withdraw' : 'Decline'}
                  </button>
                  {decideErrors[p.id] && (
                    <ActionResult kind="refused" compact testId={`decide-error-${p.id}`}>
                      {decideErrors[p.id]}
                    </ActionResult>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {decided.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-gray-600">Decided ({decided.length})</summary>
            <ul className="mt-2 space-y-2 text-xs text-gray-600">
              {decided.map((p) => (
                <li key={p.id} data-testid={`decided-${p.id}`}>
                  {KIND_LABEL[p.kind]} — {p.status}
                  {p.failure ? ` — ${p.failure}` : ''} — by {who(p.decided_by)} on {fmt(p.decided_at, shopTimezone)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}
