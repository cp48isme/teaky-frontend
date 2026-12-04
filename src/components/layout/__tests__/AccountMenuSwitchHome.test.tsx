import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AccountMenu, { shopNavigation } from '../AccountMenu';
import { clearSession, getAccessToken, sessionNavigation, setSession } from '../../../api/client';
import { resetCurrentUser } from '../../../lib/currentUser';
import type { MeResponse, MyShop } from '../../../types/auth';

/** Walk of 4 Dec 2026, step 4 (WebKit, iPhone 13): after Switch shop the
 * person landed on '/', the public landing page, though the session was alive
 * in the new shop. Ruling 4 Dec 2026: after a switch the person goes to their
 * own home in the new shop — staff to their production or admin home, a buyer
 * to their portal — by the rule sign-in uses (signedInDestination, which
 * reads GET /auth/me `home` with the new session). Never '/'. */

vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn() }), useOptionalAuth: () => ({ logout: vi.fn(), ready: true, authenticated: true }) }));

function token(org: string, roles: string[]): string {
  return `h.${btoa(JSON.stringify({ sub: 'user-1', org, roles }))}.s`;
}
function claimsOf(accessToken: string | null): { org: string; roles: string[] } {
  return JSON.parse(atob(accessToken!.split('.')[1]!));
}

// One person, two shops: a buyer at the hotel group (shop A), staff at the print shop (shop B).
const SESSIONS: Record<string, { roles: string[]; home: string }> = {
  'shop-a': { roles: ['buyer'], home: '/p/raphael' },
  'shop-b': { roles: ['printer_admin'], home: '/production/batches' },
};

// GET /auth/me answers for whatever shop the session is in now, as the server does.
const getMe = vi.fn(async (): Promise<MeResponse> => {
  const { org, roles } = claimsOf(getAccessToken());
  return { id: 'user-1', email: 'pat@example.com', display_name: 'Pat', organization_id: org, roles, home: SESSIONS[org]!.home, has_floor: org === 'shop-b' };
});
vi.mock('../../../api/auth', () => ({ getMe: () => getMe(), listMyPortals: () => Promise.resolve([]), logout: vi.fn() }));
let shops: MyShop[];
vi.mock('../../../api/shops', () => ({ listMyShops: () => Promise.resolve(shops) }));
const switchOrganization = vi.fn(async (organizationId: string) => {
  setSession({ access_token: token(organizationId, SESSIONS[organizationId]!.roles), token_type: 'bearer', expires_in: 900 });
  return true;
});
vi.mock('../../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../../api/client')>('../../../api/client');
  return { ...actual, switchOrganization: (id: string) => switchOrganization(id) };
});

function mount() {
  return render(
    <MemoryRouter>
      <AccountMenu />
    </MemoryRouter>,
  );
}

async function switchTo(organizationId: string) {
  await waitFor(() => expect(screen.getByTestId('current-shop-name')).toBeInTheDocument());
  await userEvent.click(screen.getByTestId('account-avatar'));
  await userEvent.click(screen.getByTestId(`switch-shop-${organizationId}`));
}

describe('Switch shop lands on the person’s own home in the new shop', () => {
  let toHome: ReturnType<typeof vi.spyOn>;
  let toLogin: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    clearSession();
    resetCurrentUser();
    getMe.mockClear();
    switchOrganization.mockClear();
    toHome = vi.spyOn(shopNavigation, 'toHome').mockImplementation(() => undefined);
    toLogin = vi.spyOn(sessionNavigation, 'toLogin').mockImplementation(() => undefined);
  });
  afterEach(() => {
    toHome.mockRestore();
    toLogin.mockRestore();
    clearSession();
  });

  it('a buyer switching to the shop where they are staff lands on the production home, not /', async () => {
    setSession({ access_token: token('shop-a', ['buyer']), token_type: 'bearer', expires_in: 900 });
    shops = [
      { organization_id: 'shop-a', name: 'Acme Hotels', current: true },
      { organization_id: 'shop-b', name: 'Bayside Print', current: false },
    ];
    mount();
    await switchTo('shop-b');
    await waitFor(() => expect(toHome).toHaveBeenCalledTimes(1));
    expect(toHome).toHaveBeenCalledWith('/production/batches');
    expect(toHome).not.toHaveBeenCalledWith('/');
    expect(toLogin).not.toHaveBeenCalled();
  });

  it('staff switching to the shop where they are a buyer lands on their portal, not /', async () => {
    setSession({ access_token: token('shop-b', ['printer_admin']), token_type: 'bearer', expires_in: 900 });
    shops = [
      { organization_id: 'shop-a', name: 'Acme Hotels', current: false },
      { organization_id: 'shop-b', name: 'Bayside Print', current: true },
    ];
    mount();
    await switchTo('shop-a');
    await waitFor(() => expect(toHome).toHaveBeenCalledTimes(1));
    expect(toHome).toHaveBeenCalledWith('/p/raphael');
    expect(toHome).not.toHaveBeenCalledWith('/');
    expect(toLogin).not.toHaveBeenCalled();
  });
});
