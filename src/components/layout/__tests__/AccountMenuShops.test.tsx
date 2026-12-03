import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AccountMenu, { shopNavigation } from '../AccountMenu';
import { clearSession, sessionNavigation, setSession } from '../../../api/client';
import { resetCurrentUser } from '../../../lib/currentUser';
import type { MyShop } from '../../../types/auth';

/** Shop selection (ruling 3 Dec 2026): the current shop's name is always in
 * the chrome, and a person with more than one shop switches from the account
 * menu. The switch is POST /auth/refresh naming the shop; the server
 * remembers it, so the full load that follows comes back in that shop. */

vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn() }), useOptionalAuth: () => ({ logout: vi.fn(), ready: true, authenticated: true }) }));
vi.mock('../../../api/auth', () => ({ getMe: () => Promise.reject(new Error('not answered')), logout: vi.fn() }));
let shops: () => Promise<MyShop[]>;
vi.mock('../../../api/shops', () => ({ listMyShops: () => shops() }));
const switchOrganization = vi.fn();
vi.mock('../../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../../api/client')>('../../../api/client');
  return { ...actual, switchOrganization: (id: string) => switchOrganization(id) };
});

const TOKEN = `h.${btoa(JSON.stringify({ sub: 'user-1', org: 'shop-b', roles: ['printer_admin'] }))}.s`;
const SHOP_A: MyShop = { organization_id: 'shop-a', name: 'Acme Hotels', current: false };
const SHOP_B: MyShop = { organization_id: 'shop-b', name: 'Bayside Print', current: true };

function mount(onDark = false) {
  return render(
    <MemoryRouter>
      <AccountMenu onDark={onDark} />
    </MemoryRouter>,
  );
}

describe('shop selection in the account menu', () => {
  let toHome: ReturnType<typeof vi.spyOn>;
  let toLogin: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    clearSession();
    setSession({ access_token: TOKEN, token_type: 'bearer', expires_in: 900 });
    resetCurrentUser();
    switchOrganization.mockReset();
    toHome = vi.spyOn(shopNavigation, 'toHome').mockImplementation(() => undefined);
    toLogin = vi.spyOn(sessionNavigation, 'toLogin').mockImplementation(() => undefined);
  });
  afterEach(() => {
    toHome.mockRestore();
    toLogin.mockRestore();
    clearSession();
  });

  it('shows the current shop name beside the avatar, on both shells', async () => {
    shops = () => Promise.resolve([SHOP_A, SHOP_B]);
    const { unmount } = mount();
    await waitFor(() => expect(screen.getByTestId('current-shop-name')).toHaveTextContent('Bayside Print'));
    unmount();
    mount(true);
    await waitFor(() => expect(screen.getByTestId('current-shop-name')).toHaveTextContent('Bayside Print'));
  });

  it('a person with one shop sees its name and no Switch shop', async () => {
    shops = () => Promise.resolve([{ ...SHOP_B }]);
    mount();
    await waitFor(() => expect(screen.getByTestId('current-shop-name')).toHaveTextContent('Bayside Print'));
    await userEvent.click(screen.getByTestId('account-avatar'));
    expect(screen.queryByTestId('switch-shop')).toBeNull();
  });

  it('lists every shop held, the current one marked and not clickable', async () => {
    shops = () => Promise.resolve([SHOP_A, SHOP_B]);
    mount();
    await waitFor(() => expect(screen.getByTestId('current-shop-name')).toBeInTheDocument());
    await userEvent.click(screen.getByTestId('account-avatar'));
    expect(screen.getByTestId('switch-shop')).toHaveTextContent('Switch shop');
    expect(screen.getByTestId('switch-shop-shop-b')).toBeDisabled();
    expect(screen.getByTestId('switch-shop-shop-b')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('switch-shop-shop-a')).toBeEnabled();
  });

  it('switching asks the server for that shop, then reloads into it', async () => {
    shops = () => Promise.resolve([SHOP_A, SHOP_B]);
    switchOrganization.mockResolvedValue(true);
    mount();
    await waitFor(() => expect(screen.getByTestId('current-shop-name')).toBeInTheDocument());
    await userEvent.click(screen.getByTestId('account-avatar'));
    await userEvent.click(screen.getByTestId('switch-shop-shop-a'));
    expect(switchOrganization).toHaveBeenCalledWith('shop-a');
    await waitFor(() => expect(toHome).toHaveBeenCalledTimes(1));
    expect(toLogin).not.toHaveBeenCalled();
  });

  it('a refused switch (the shop is no longer held) goes to sign in, not to another shop', async () => {
    shops = () => Promise.resolve([SHOP_A, SHOP_B]);
    switchOrganization.mockResolvedValue(false);
    mount();
    await waitFor(() => expect(screen.getByTestId('current-shop-name')).toBeInTheDocument());
    await userEvent.click(screen.getByTestId('account-avatar'));
    await userEvent.click(screen.getByTestId('switch-shop-shop-a'));
    await waitFor(() => expect(toLogin).toHaveBeenCalledTimes(1));
    expect(toHome).not.toHaveBeenCalled();
  });

  it('shows no shop name when the list cannot be read', async () => {
    shops = () => Promise.reject(new Error('down'));
    mount();
    await waitFor(() => expect(screen.getByTestId('account-avatar')).toBeInTheDocument());
    expect(screen.queryByTestId('current-shop-name')).toBeNull();
  });
});
