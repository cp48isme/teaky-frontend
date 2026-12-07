import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { logout as apiLogout } from '../../api/auth';
import { sessionNavigation, switchOrganization } from '../../api/client';
import { useOptionalAuth } from '../../contexts/AuthContext';
import { initialsFor, labelFor, signedInIdentity, type SignedInIdentity } from '../../lib/identity';
import { loadCurrentUser } from '../../lib/currentUser';
import { useMyShops } from '../../hooks/useMyShops';
import { signedInDestination } from '../../hooks/usePostLoginRedirect';
import { useThemePreference, type ThemePreference } from '../../lib/theme';
import { forgetSessionCaches } from '../../lib/sessionCaches';
import type { MeResponse } from '../../types/auth';

/** Where a switch of shop goes: a full load of the person's own home in the
 * new shop (ruling 4 Dec 2026) — staff to their production or admin home, a
 * buyer to their portal — decided by signedInDestination, the same rule
 * sign-in uses; never '/', the public landing page. The reload is the point —
 * no page keeps another shop's data, and the session comes back through the
 * server's remembered shop (ruling 3 Dec 2026). An object so tests can
 * observe it. */
export const shopNavigation = {
  toHome(home: string): void {
    window.location.assign(home);
  },
};

/** Switch the session to another of the person's shops and land on their
 * home there (a full load), or sign in again when the server refuses. Shared
 * by the account menu and the wrong-shop notice (walk 4 Dec 2026, F12). */
export async function switchToShop(organizationId: string): Promise<void> {
  const switched = await switchOrganization(organizationId);
  forgetSessionCaches();
  if (switched) shopNavigation.toHome(await signedInDestination());
  else sessionNavigation.toLogin();
}

/** The account menu both shells share (dispatch 19 Nov 2026): the avatar with
 * the person's initials; the menu names the person — from GET /auth/me (the
 * source; read once per sign-in), with the browser's own record of the
 * sign-in as the fallback only while that request is in flight or has
 * failed — never the user id. It offers Account, Settings (staff only where
 * the shell says so) and Sign out, which ends the session on the server at
 * once (#272) and clears this browser. Shop selection (ruling 3 Dec 2026):
 * the current shop's name is always shown beside the avatar, and a person who
 * holds roles in more than one shop switches here. */
export default function AccountMenu({ showSettings = true, onDark = false, shopInHeader = true }: { showSettings?: boolean; onDark?: boolean; shopInHeader?: boolean }) {
  const auth = useOptionalAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  useEffect(() => {
    let cancelled = false;
    const pending = loadCurrentUser();
    if (pending === null) return;
    pending.then(
      (answer) => {
        if (!cancelled) setMe(answer);
      },
      () => {
        // The fallback stands; nothing to do.
      },
    );
    return () => {
      cancelled = true;
    };
    // Walk of rev 46 (23 Nov 2026, t10 a): read again when the session becomes
    // ready or changes, so a shell mounted before the silent refresh answered
    // still shows the person, not the fallback.
  }, [auth?.ready, auth?.authenticated]);
  // Dark mode (rev 47): the floor's per-user theme — shown where the menu sits on the floor (onDark).
  const [theme, setTheme] = useThemePreference();
  const identity: SignedInIdentity = me
    ? { email: me.email, displayName: me.display_name }
    : signedInIdentity();
  const shops = useMyShops(`${auth?.ready}:${auth?.authenticated}`);
  const currentShop = shops.find((shop) => shop.current) ?? null;
  const [switching, setSwitching] = useState(false);
  const label = labelFor(identity);
  const initials = initialsFor(identity);

  const handleLogout = async () => {
    setOpen(false);
    // Through the provider when there is one (it flips the guarded routes);
    // the API's own sign-out otherwise.
    await (auth ? auth.logout() : apiLogout());
    forgetSessionCaches();
    navigate('/login');
  };

  const handleSwitch = async (organizationId: string) => {
    setSwitching(true);
    // POST /auth/refresh naming the shop: the server checks the person holds
    // it and remembers it. A refusal ends the session (the server clears the
    // cookie), so the person signs in again.
    // The home is read with the new session (its shop and its roles there),
    // so a person who is staff in one shop and a buyer in another lands on
    // the right side of each.
    setOpen(false);
    await switchToShop(organizationId);
  };

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  return (
    <div ref={ref} className="relative flex items-center gap-2" data-testid="account-menu">
      {currentShop && shopInHeader ? (
        // F14 (walk 4 Dec 2026): which shop, in the header of every staff
        // page, labelled, from the session's own shops — never a stored name.
        <span
          className={`flex min-w-0 items-baseline gap-1 rounded-full px-2 py-0.5 ${onDark ? 'bg-white/10' : 'bg-stone-100'}`}
          data-testid="current-shop"
        >
          <span className={`text-xs uppercase tracking-wide ${onDark ? 'text-white/70' : 'text-gray-500'}`}>Shop</span>
          <span
            className={`max-w-[9rem] truncate text-sm font-semibold sm:max-w-[16rem] ${onDark ? 'text-white' : 'text-bark'}`}
            title={currentShop.name}
            data-testid="current-shop-name"
          >
            {currentShop.name}
          </span>
        </span>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label ? `Account menu for ${label}` : 'Account menu'}
        className={
          onDark
            ? 'flex h-8 w-8 items-center justify-center rounded-full bg-white text-xs font-semibold text-teak-dark ring-2 ring-white/70 transition hover:bg-stone-100'
            : 'flex h-8 w-8 items-center justify-center rounded-full bg-teak-dark text-xs font-semibold text-white transition hover:bg-teak'
        }
        title={label}
        data-testid="account-avatar"
      >
        {initials}
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-2 w-52 rounded-lg border border-gray-100 bg-white py-1 text-left shadow-lg">
          <div className="border-b border-gray-100 px-4 py-2">
            <p className="truncate text-sm font-medium text-brand-dark" data-testid="account-menu-name">
              {label || 'Signed in'}
            </p>
            {identity.displayName && identity.email ? (
              <p className="truncate text-xs text-gray-500" data-testid="account-menu-email">
                {identity.email}
              </p>
            ) : null}
            {currentShop ? (
              // W6 (Clayton's walk, 5 Dec 2026): the current shop's full name,
              // wrapped, never cut — for every sign-in, one shop or several.
              <p className="mt-1 text-xs text-gray-700" style={{ overflowWrap: 'anywhere' }} data-testid="account-menu-shop">
                <span className="uppercase tracking-wide text-gray-500">Shop </span>
                {currentShop.name}
              </p>
            ) : null}
          </div>
          {shops.length > 1 ? (
            <div className="border-b border-gray-100 py-1" data-testid="switch-shop">
              <p className="px-4 pt-1 text-xs uppercase tracking-wide text-gray-500">Switch shop</p>
              {shops.map((shop) => (
                <button
                  key={shop.organization_id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={shop.current}
                  disabled={shop.current || switching}
                  onClick={() => void handleSwitch(shop.organization_id)}
                  className={`block w-full truncate px-4 py-2 text-left text-sm transition ${shop.current ? 'font-medium text-teak-dark' : 'text-gray-700 hover:bg-gray-50'}`}
                  title={shop.name}
                  data-testid={`switch-shop-${shop.organization_id}`}
                >
                  {shop.current ? '✓ ' : ''}
                  {shop.name}
                </button>
              ))}
            </div>
          ) : null}
          <Link to="/account" role="menuitem" onClick={() => setOpen(false)} className="block px-4 py-2 text-sm text-gray-700 transition hover:bg-gray-50">
            Account
          </Link>
          {onDark ? (
            <div className="border-t border-gray-100 px-4 py-2" data-testid="theme-control">
              <p className="text-xs uppercase tracking-wide text-gray-500">Theme</p>
              <div className="mt-1 flex gap-1" role="radiogroup" aria-label="Theme">
                {(['system', 'light', 'dark'] as ThemePreference[]).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    role="radio"
                    aria-checked={theme === choice}
                    onClick={() => setTheme(choice)}
                    className={`rounded px-2 py-1 text-xs ${theme === choice ? 'bg-teak-dark text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                    data-testid={`theme-${choice}`}
                  >
                    {choice === 'system' ? 'System' : choice === 'light' ? 'Light' : 'Dark'}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {showSettings ? (
            <Link to="/settings/team" role="menuitem" onClick={() => setOpen(false)} className="block px-4 py-2 text-sm text-gray-700 transition hover:bg-gray-50">
              Settings
            </Link>
          ) : null}
          <button type="button" role="menuitem" onClick={handleLogout} className="block w-full px-4 py-2 text-left text-sm text-gray-700 transition hover:bg-gray-50">
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
