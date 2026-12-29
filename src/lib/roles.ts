/** The signed-in user's roles, read from the access token's claims (the
 * backend puts `roles` in the JWT; AuthenticatedUser on the server). Used to
 * show the production screens read-only to a shadow_reader (dispatch 16 Nov
 * 2026, item 5): the role holds production:shadow_read and nothing else, so
 * the pages fetch only the three routes it may read and offer no action. */

import { getAccessToken } from '../api/client';

export function currentRoles(): string[] {
  try {
    const token = getAccessToken();
    if (!token) return [];
    const parts = token.split('.');
    if (parts.length !== 3) return [];
    const payload = JSON.parse(atob(parts[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    return Array.isArray(payload.roles) ? payload.roles.filter((r: unknown): r is string => typeof r === 'string') : [];
  } catch {
    return [];
  }
}

export function isShadowReader(roles: string[] = currentRoles()): boolean {
  return roles.includes('shadow_reader') && !roles.some((r) => r !== 'shadow_reader' && PRODUCTION_ROLES.has(r));
}

/** Roles that may act on the production screens: exactly the holders of
 * order:release in the backend's auth/permissions.py — printer_admin, the
 * order desk (S2, backend #399) and the platform's super_admin. Until the ruling of 26 Nov 2026 (item 4) this set
 * also named sales_rep, sales_team_lead and store_creator, which hold no
 * order:release: they were shown Production and landed on a floor that
 * answered 403 on every list. The permission model is the truth; this list
 * only mirrors it for rendering before GET /auth/me has answered. */
const PRODUCTION_ROLES = new Set(['super_admin', 'printer_admin', 'order_desk']);

/** Roles that hold production:rules in the backend's auth/permissions.py:
 * super_admin (every permission) and printer_admin; never the order desk or
 * Floor (S2). Mirrored here only to
 * decide what to render; the server refuses everyone else (403). */
const PRODUCTION_RULES_ROLES = new Set(['super_admin', 'printer_admin']);

export function hasProductionRules(roles: string[] = currentRoles()): boolean {
  return roles.some((r) => PRODUCTION_RULES_ROLES.has(r));
}

/** Roles that hold intake:pull in the backend's auth/permissions.py:
 * super_admin (every permission), printer_admin and order_desk; never Floor,
 * the shadow reader or a buyer. The mail review list's two routes are
 * intake:pull. Mirrored here only to decide what to render; the server
 * refuses everyone else (403). */
const INTAKE_PULL_ROLES = new Set(['super_admin', 'printer_admin', 'order_desk']);

export function hasIntakePull(roles: string[] = currentRoles()): boolean {
  return roles.some((r) => INTAKE_PULL_ROLES.has(r));
}

/** Walk t07/t09 (20 Nov 2026): a role with a floor grant — staff who may act
 * on production (order:release), or the read-only shadow reader
 * (production:shadow_read) — gets Production in the admin sidebar. Once
 * GET /auth/me has answered, the server's has_floor decides with it
 * (Sidebar). */
/** A sign-in that may act on production (order:release): printer_admin,
 * order_desk (S2) or super_admin. A read-only sign-in (shadow_reader) and a
 * Floor-only sign-in never may. */
export function canActOnProduction(roles: string[] = currentRoles()): boolean {
  return roles.some((r) => PRODUCTION_ROLES.has(r));
}

export function hasFloorRole(roles: string[] = currentRoles()): boolean {
  return roles.some((r) => PRODUCTION_ROLES.has(r) || r === 'shadow_reader' || r === 'floor_worker');
}

/** S2 (role spec §3.7): a Floor user holds only the floor (production:floor
 * and production:floor_release) — the floor page and Last scans, nothing
 * else. The server is the gate; this only hides what would answer 403. */
export function isFloorOnly(roles: string[] = currentRoles()): boolean {
  return roles.length > 0 && roles.every((r) => r === 'floor_worker');
}

/** S2: the order desk without an admin role — the production shell without
 * Settings and without the shop admin side. */
export function isDeskOnly(roles: string[] = currentRoles()): boolean {
  return roles.includes('order_desk') && !roles.some((r) => r === 'printer_admin' || r === 'super_admin');
}

export const FLOOR_LANDING = '/production/floor';

/** Buyer roles land on the portal they were invited to (ruling 17 Nov 2026,
 * BLOCKS: Andrew's shadow_reader invitation landed him on the Sandbox Hotel
 * ordering page because the accept page routed by the invitation's portal,
 * not its role). The shadow_reader lands on the production screens — the
 * only screens its grant reads. A staff role lands on /dashboard (ruling 26
 * Nov 2026 item 8(a), RGI prep): an RGI admin whose shop has no press-run
 * config and no units landed on an empty floor; nothing the API exposes says
 * honestly whether a shop has a floor (press-run-config and
 * production-settings answer defaults for a shop without one), so every staff
 * role lands where its later sign-ins already land (usePostLoginRedirect) and
 * Production is one click away in the sidebar. The sign-in path routes the
 * shadow_reader to /production/batches and staff to /dashboard; this is the
 * one rule for both. */
const BUYER_ROLES = new Set(['end_user', 'portal_admin', 'sub_portal_admin']);

/** The platform operator (Teaky's own super_admin): the one sign-in that
 * operates the agent, analytics and message surfaces a print shop never
 * does (navigation 1b, 28 Nov 2026). */
export function isPlatformOperator(roles: string[] = currentRoles()): boolean {
  return roles.includes('super_admin');
}

export const PRODUCTION_LANDING = '/production/batches';
export const STAFF_LANDING = '/dashboard';

export function isBuyerRole(role: string | null | undefined): boolean {
  return BUYER_ROLES.has((role ?? '').trim().toLowerCase());
}

/** Where an accepted invitation lands when the server has not said (an
 * older server; ruling 26 Nov 2026 item 4 makes GET /auth/me's `home` the
 * answer and this the fallback): a buyer on the invited portal (the site root
 * when the invitation names none); the shadow_reader on the production
 * screens; every other role — the shop's staff — on /dashboard, never the
 * floor, portal or no portal. */
export function landingForInvitation(role: string | null | undefined, portalSlug: string | null | undefined): string {
  if (isBuyerRole(role)) return portalSlug ? `/p/${portalSlug}` : '/';
  if ((role ?? '').trim().toLowerCase() === 'shadow_reader') return PRODUCTION_LANDING;
  if ((role ?? '').trim().toLowerCase() === 'floor_worker') return FLOOR_LANDING;
  if ((role ?? '').trim().toLowerCase() === 'order_desk') return PRODUCTION_LANDING;
  return STAFF_LANDING;
}

/** The signed-in user's id (the token's `sub`), so a proposal the caller made
 * offers "Withdraw" where another person's offers "Decline" (ruling 17 Nov
 * 2026: under require_second_approver the proposer's own decline is a
 * withdrawal). Null when no token is held or it does not parse. */
export function currentUserId(): string | null {
  try {
    const token = getAccessToken();
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

/** The signed-in user's shop (the token's `org`); null when no token is held
 * or it does not parse. M12 (5 Dec 2026): the webhook address names it. */
export function currentOrganizationId(): string | null {
  try {
    const token = getAccessToken();
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.org === 'string' ? payload.org : null;
  } catch {
    return null;
  }
}

/** M12: the DocketManager webhook address for a shop, its id filled in. */
export function docketWebhookUrl(origin: string, organizationId: string | null): string {
  return organizationId ? `${origin}/webhooks/docketmanager/${organizationId}` : '';
}

/** Who may edit the shop's company page (t06, 19 Nov 2026): the roles that
 * hold settings:manage on the server — the printer_admin (and the platform's
 * super_admin). Everyone else on the settings hub reads. */
export function canEditCompany(roles: string[] = currentRoles()): boolean {
  return roles.includes('printer_admin') || roles.includes('super_admin');
}

/** Who may answer a price hold on an order: the roles that hold
 * pricing:answer on the server, the printer_admin, the order desk (S2,
 * backend #399) and the platform's super_admin. Tax settle is not decided
 * here: see canSettleTax. */
export function canAnswerMoney(roles: string[] = currentRoles()): boolean {
  return roles.includes('printer_admin') || roles.includes('order_desk') || roles.includes('super_admin');
}

/** Who may settle a held order's tax (POST /orders/{id}/tax/settle): the
 * roles that hold tax:settle on the server, the printer_admin and the
 * platform's super_admin; never the order desk (Clayton's word, 8 Dec
 * 2026). */
export function canSettleTax(roles: string[] = currentRoles()): boolean {
  return roles.includes('printer_admin') || roles.includes('super_admin');
}

/** Who may reopen a recorded or started batch to new lines (POST
 * /release-units/{id}/reopen-to-placement): the roles that hold
 * production:reopen on the server, the printer_admin and the platform's
 * super_admin; never the order desk (Clayton's word, 8 Dec 2026). */
export function canReopenBatches(roles: string[] = currentRoles()): boolean {
  return roles.includes('printer_admin') || roles.includes('super_admin');
}

/** Who may cancel orders and close what a cancel left (the follow-ups' Mark
 * done, backend W6): the roles that hold order:cancel on the server, the
 * printer_admin and the platform's super_admin; never the order desk or
 * Floor (S2). */
export function canCancelOrders(roles: string[] = currentRoles()): boolean {
  return roles.includes('printer_admin') || roles.includes('super_admin');
}

/** The shop admin surface (t03, ruled 19 Nov 2026) is the printer_admin's:
 * team:manage. The shadow_reader never sees it; buyers never do. */
export function canAdministerShop(roles: string[] = currentRoles()): boolean {
  return roles.includes('printer_admin') || roles.includes('super_admin');
}

/** Role codes in words (walk C5, 26 Nov 2026: the Admin page and the members
 * list rendered `end_user` and `shadow_reader`). One map for every screen
 * that names a role; an unknown code falls back to its words with the
 * underscores dropped. */
export const ROLE_LABELS: Record<string, string> = {
  end_user: 'Buyer',
  portal_admin: 'Portal admin',
  sub_portal_admin: 'Portal sub-admin',
  printer_admin: 'Printer admin',
  sales_rep: 'Sales rep',
  sales_team_lead: 'Sales team lead',
  store_creator: 'Store creator',
  shadow_reader: 'Shadow reader',
  billing_contact: 'Billing contact',
  super_admin: 'Teaky admin',
  floor_worker: 'Floor',
  order_desk: 'Desk',
};

export function roleLabel(role: string | null | undefined): string {
  const code = (role ?? '').trim();
  if (!code) return '—';
  return ROLE_LABELS[code.toLowerCase()] ?? code.replace(/_/g, ' ');
}

/** S2 (Clayton, 6 Dec 2026): what the three staff roles get, one line each,
 * shown under the invite's role choice (no default). Written from the role
 * spec's §2 permissions. */
export const STAFF_ROLE_GETS: Record<string, string> = {
  floor_worker: 'Uses the floor page on a station phone: scans batches in and out of each step, holds a batch with a note, and releases a hold placed on the floor. No orders, prices or settings.',
  // Clayton's words, 8 Dec 2026 (14:30; 21:36: "MIS settings"; Void named by its control's label "Void this order"); "DocketManager numbers" added now #406 is in; the Void clause in Fable's wording, Clayton's word 9 Dec 08:14.
  order_desk: "Works the orders, batches and held work: answers and releases holds, pushes batches out, corrects orders, and keeps products and stock up to date. Settling tax, reopening a batch, cancelling an order (the desk can propose to Void one instead; a second person approves), the team, MIS settings, settings, DocketManager numbers and QuickBooks stay with the shop's admin.",
  // Clayton's words, 8 Dec 2026 (14:30; 21:36: "MIS settings"); "DocketManager numbers" added now #406 is in.
  printer_admin: 'Runs the shop: everything the desk does, plus settling tax, reopening a batch, cancelling an order, the team, settings, MIS settings, DocketManager numbers and QuickBooks.',
};
