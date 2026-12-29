import type { ReactNode } from 'react';
import AuthedImage from '../ui/AuthedImage';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, useLocation } from 'react-router-dom';
import { listProposals } from '../../api/proposals';
import { PROPOSALS_CHANGED_EVENT } from '../../lib/proposalsEvents';
import AccountMenu from '../layout/AccountMenu';
import SiteFooter from '../layout/SiteFooter';
import HelpLink from '../layout/HelpLink';
import { FLOOR_LANDING, hasIntakePull, isDeskOnly, isFloorOnly, isShadowReader } from '../../lib/roles';
import { useProductionShell } from '../../hooks/useProductionShell';
import { themeAttribute, useThemePreference } from '../../lib/theme';
import { useMaxWidth } from '../../hooks/useMaxWidth';

/** The production side's shell (canvas boards 1–5, 5–6 Nov 2026): the
 * co-branded header and the teak sidebar with the production vocabulary —
 * orders, batches, held, products, floor. The mark and the name are the
 * signed-in organisation's (ruling 18 Nov 2026, from the +shadowprobe walk):
 * the shop's own mark with "Powered by Teaky" beside it, or Teaky's own mark
 * alone when the shop has none; nothing is shown while they load. */

const TEAKY_WORDMARK = '/production/teaky-wordmark-white.png';

const INK = '#1c1917'; // the header and nav stay brand-dark on both themes
const LEAF = '#7cb342';

const NAV: { to: string; label: string; built: boolean; intakeOnly?: boolean }[] = [
  { to: '/production/orders', label: 'All Channel Orders', built: true },
  { to: '/production/batches', label: 'Batches', built: true },
  { to: '/production/held', label: 'Held', built: true },
  // Rev 48 walk (30 Nov 2026), item 7: proposals are made and decided on a page of their own; the item carries the waiting count.
  { to: '/production/proposals', label: 'Proposals', built: true },
  { to: '/production/stocked-goods', label: 'Stocked goods', built: true },
  { to: '/production/products', label: 'Products', built: true },
  { to: '/production/floor', label: 'Floor', built: true },
  // C3 (Guardian, 28 Dec 2026): PageDNA mail the intake did not take, for holders of intake:pull only.
  { to: '/production/mail-review', label: 'Mail review', built: true, intakeOnly: true },
  // Navigation 1c (28 Nov 2026): the production settings are Settings → Floor in the one hub (the avatar menu's Settings).
];

/** The read-only shell (dispatch 16 Nov 2026, item 5): a shadow_reader sees
 * All Channel Orders, Batches and Held — what the three routes it may read
 * return — and no action anywhere. */
const READ_ONLY_NAV = new Set(['/production/orders', '/production/batches', '/production/held']);

/** Ruling 1 Dec 2026 (Guardian, item 3): at phone width the side menu folds
 * behind a Menu button so a station's picker and camera button are on the
 * first screen. Wider than this, the menu is the sidebar it always was. */
export const PHONE_MAX_WIDTH = 640;

export default function ProductionLayout({ children, footnote, readOnly = isShadowReader() }: { children: ReactNode; footnote?: string; readOnly?: boolean }) {
  // S2 (role spec §3.7): Floor sees the floor only and is sent there from any
  // other production page; Desk sees no Settings and no shop admin side.
  const floorOnly = isFloorOnly();
  const deskOnly = isDeskOnly();
  const location = useLocation();
  const intake = hasIntakePull();
  const nav = floorOnly ? NAV.filter((item) => item.to === FLOOR_LANDING) : readOnly ? NAV.filter((item) => READ_ONLY_NAV.has(item.to)) : NAV.filter((item) => !item.intakeOnly || intake);
  const staffSide = !readOnly && !floorOnly && !deskOnly;
  // The proposals waiting for a decision, on the nav item (staff only: the proposals routes are production:act).
  const waiting = useProposalsWaiting(!readOnly && !floorOnly);
  const shell = useProductionShell();
  // Dark mode (ruling 20 Nov 2026, rev 47): the floor follows the system setting with a per-user choice.
  const [theme] = useThemePreference();
  const teakysOwn = shell !== null && shell.mark.source === 'teaky';
  const phone = useMaxWidth(PHONE_MAX_WIDTH);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const navHidden = phone && !menuOpen;
  // Escape closes the open menu and gives focus back to the button.
  useEffect(() => {
    if (!phone || !menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [phone, menuOpen]);
  if (floorOnly && !location.pathname.startsWith(FLOOR_LANDING)) return <Navigate to={FLOOR_LANDING} replace />;
  return (
    <div className="production-root" data-theme={themeAttribute(theme)} data-testid="production-root" style={{ minHeight: '100vh', background: 'var(--sg-page)', color: 'var(--sg-ink)', fontFamily: "'DM Sans', system-ui, sans-serif" }}>
      <header
        // W8 (Clayton's walk, 5 Dec 2026): on a phone, one row — Menu, the
        // shop's mark, the avatar; the rest is in the menu.
        style={{ display: 'flex', flexWrap: phone ? 'nowrap' : 'wrap', alignItems: 'center', gap: phone ? 10 : 16, padding: phone ? '8px 16px' : '10px 24px', background: INK, borderBottom: `3px solid ${LEAF}` }}
        data-testid="production-header"
      >
        {phone ? (
          <button
            ref={menuButton}
            type="button"
            aria-expanded={menuOpen}
            aria-controls="production-menu"
            onClick={() => setMenuOpen((open) => !open)}
            data-testid="production-menu-button"
            style={{ color: '#f5f0e8', background: 'transparent', fontSize: 15, fontWeight: 500, border: '1px solid rgba(255,255,255,0.3)', borderRadius: 8, padding: '8px 12px', minHeight: 40, cursor: 'pointer', font: 'inherit' }}
          >
            {menuOpen ? 'Close menu' : 'Menu'}
          </button>
        ) : null}
        {shell === null ? (
          <div style={{ height: 44 }} data-testid="shell-loading" />
        ) : (
          // Walk t09 (20 Nov 2026): the mark is the way home — the dashboard for staff, Batches for a read-only reader.
          <Link to={floorOnly ? FLOOR_LANDING : readOnly || deskOnly ? '/production/batches' : '/dashboard'} style={{ display: 'block' }} data-testid="shell-mark-link">
            {teakysOwn ? (
              <img src={TEAKY_WORDMARK} alt="Teaky" style={{ height: 36, width: 'auto', display: 'block' }} data-testid="shell-mark" data-source="teaky" />
            ) : (
              <AuthedImage src={shell.mark.url} alt={shell.mark.alt} style={{ height: 44, width: 'auto', display: 'block' }} data-testid="shell-mark" data-source={shell.mark.source} />
            )}
          </Link>
        )}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: phone ? 10 : 16 }}>
          {shell !== null && !teakysOwn && !phone ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#cfc9c2' }} data-testid="powered-by">
              Powered by <img src={TEAKY_WORDMARK} alt="Teaky" style={{ height: 30, width: 'auto', display: 'block' }} />
            </div>
          ) : null}
          {/* Navigation (28 Nov 2026, kkqk 1a): the header link to the shop side, and the "?" to the manual. */}
          {staffSide && !phone ? (
            <Link to="/dashboard" style={{ color: '#f5f0e8', fontSize: 14, fontWeight: 500, textDecoration: 'none', border: '1px solid rgba(255,255,255,0.3)', borderRadius: 999, padding: '6px 12px' }} data-testid="to-admin-link">
              ← Shop admin
            </Link>
          ) : null}
          {phone ? null : <HelpLink onDark />}
          {/* The same account menu as the admin shell (dispatch 19 Nov 2026);
              Settings is staff's, a read-only reader gets Account and Sign out. */}
          <AccountMenu showSettings={staffSide} onDark shopInHeader={!phone} />
        </div>
      </header>
      <div style={{ display: 'flex', flexWrap: 'wrap', minHeight: 'calc(100vh - 67px)' }}>
        <nav
          id="production-menu"
          aria-label="Production"
          hidden={navHidden}
          // On a phone a chosen link closes the menu (the page underneath changes).
          onClick={phone ? (event) => { if ((event.target as HTMLElement).closest('a')) setMenuOpen(false); } : undefined}
          style={{ flex: phone ? '1 1 100%' : '0 0 200px', display: navHidden ? 'none' : 'flex', background: 'var(--sg-nav-bg)', color: 'var(--sg-nav-text)', padding: '24px 0', flexDirection: 'column', gap: 2 }}
        >
          <div style={{ padding: '0 20px 20px', fontWeight: 600, color: 'var(--sg-nav-title)', fontSize: 15, minHeight: 38 }} data-testid="shell-name">
            {shell?.name ?? ''}
          </div>
          {staffSide ? (
            <NavLink to="/dashboard" style={{ display: 'block', padding: '10px 20px', color: 'var(--sg-nav-item)', textDecoration: 'none', borderBottom: '1px solid rgba(255,255,255,0.12)', marginBottom: 6 }} data-testid="dashboard-link">
              ← Dashboard
            </NavLink>
          ) : null}
          {nav.map((item) =>
            item.built ? (
              <NavLink
                key={item.to}
                to={item.to}
                style={({ isActive }) => ({
                  display: 'block',
                  padding: '10px 20px',
                  color: isActive ? 'var(--sg-nav-title)' : 'var(--sg-nav-item)',
                  background: isActive ? 'var(--sg-nav-active-bg)' : 'transparent',
                  fontWeight: isActive ? 500 : 400,
                  textDecoration: 'none',
                })}
              >
                {item.label}
                {item.to === '/production/proposals' && waiting > 0 ? (
                  <span style={{ marginLeft: 8, display: 'inline-block', minWidth: 22, padding: '1px 7px', borderRadius: 999, background: 'var(--sg-warn-bg)', color: 'var(--sg-warn)', fontSize: 12, fontWeight: 600, textAlign: 'center' }} data-testid="proposals-waiting-count" title={`${waiting} proposal${waiting === 1 ? '' : 's'} waiting for a decision`}>
                    {waiting}
                  </span>
                ) : null}
              </NavLink>
            ) : (
              <span key={item.to} aria-disabled="true" title="Not built yet" style={{ display: 'block', padding: '10px 20px', color: 'var(--sg-nav-note)', opacity: 0.7 }}>
                {item.label}
              </span>
            ),
          )}
          {readOnly ? (
            <div data-testid="read-only-note" style={{ padding: '10px 20px', color: 'var(--sg-nav-note)', fontSize: 13 }}>
              Read-only view
            </div>
          ) : null}
          {phone ? (
            // W8: what left the phone header lives here.
            <div data-testid="menu-extras" style={{ display: 'flex', flexDirection: 'column', gap: 2, borderTop: '1px solid rgba(255,255,255,0.12)', marginTop: 6, paddingTop: 6 }}>
              {!readOnly ? (
                <NavLink to="/dashboard" style={{ display: 'block', padding: '10px 20px', color: 'var(--sg-nav-item)', textDecoration: 'none' }} data-testid="menu-shop-admin">
                  Shop admin
                </NavLink>
              ) : null}
              <NavLink to="/help" style={{ display: 'block', padding: '10px 20px', color: 'var(--sg-nav-item)', textDecoration: 'none' }} data-testid="menu-help">
                Help
              </NavLink>
              {shell !== null && !teakysOwn ? (
                <div style={{ padding: '10px 20px', fontSize: 13, color: 'var(--sg-nav-note)' }} data-testid="menu-powered-by">
                  Powered by Teaky
                </div>
              ) : null}
            </div>
          ) : null}
          {footnote ? <div style={{ padding: '10px 20px', color: 'var(--sg-nav-note)', fontSize: 13, marginTop: 'auto' }}>{footnote}</div> : null}
          <NavLink to="/account" style={{ display: 'block', padding: '10px 20px', color: 'var(--sg-nav-item)', textDecoration: 'none', marginTop: footnote ? 0 : 'auto' }} data-testid="account-link">
            Account · sign out
          </NavLink>
        </nav>
        <main className="production-tokens" style={{ flex: '999 1 560px', minWidth: 0, padding: phone ? '20px 16px' : '28px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>{children}</main>
      </div>
      <div className="production-tokens">
        <SiteFooter />
      </div>
    </div>
  );
}

/** The floor's colours as tokens (dark mode, 23 Nov 2026): every screen reads these; the dark block in index.css redefines them. */
export const colors = { ink: 'var(--sg-ink)', leaf: 'var(--sg-brand-leaf)', teak: 'var(--sg-brand-teak)', stem: 'var(--sg-brand-stem)', vein: 'var(--sg-ok)' };

/** How many proposals wait for a decision — read once per page for the nav
 * item (rev 48 walk, item 7); a refused or failed read counts as none. */
export function useProposalsWaiting(enabled: boolean): number {
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const read = () => {
      listProposals({ status: 'proposed' })
        .then((list) => { if (alive) setWaiting(list.filter((p) => p.status === 'proposed').length); })
        .catch(() => { if (alive) setWaiting(0); });
    };
    read();
    // A propose or a decision on the panel re-reads the count without a page load.
    window.addEventListener(PROPOSALS_CHANGED_EVENT, read);
    return () => { alive = false; window.removeEventListener(PROPOSALS_CHANGED_EVENT, read); };
  }, [enabled]);
  return waiting;
}
