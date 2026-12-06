import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AccountMenu from '../AccountMenu';
import { clearSession, setSession } from '../../../api/client';
import { resetCurrentUser } from '../../../lib/currentUser';
import { openJobTicket } from '../../../api/production';
import type { MyShop } from '../../../types/auth';

/** D6, W6 and W8 (Clayton's walk, 5 Dec 2026): the shop's full name in the
 * account menu for every sign-in, and a phone header that leaves the name to
 * the menu. D7: the ticket tab opens inside the tap. */

vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn() }), useOptionalAuth: () => ({ logout: vi.fn(), ready: true, authenticated: true }) }));
vi.mock('../../../api/auth', () => ({ getMe: () => Promise.reject(new Error('not answered')), logout: vi.fn() }));
let shops: () => Promise<MyShop[]>;
vi.mock('../../../api/shops', () => ({ listMyShops: () => shops() }));

const TOKEN = `h.${btoa(JSON.stringify({ sub: 'user-1', org: 'shop-b', roles: ['printer_admin'] }))}.s`;
const LONG = 'Single Source US — Kansas City Production (shadow)';

beforeEach(() => {
  clearSession();
  setSession({ access_token: TOKEN, token_type: 'bearer', expires_in: 900 });
  resetCurrentUser();
});

describe('the shop name (W6, D6, W8)', () => {
  it('W6: a one-shop sign-in sees the full shop name in the menu, wrapped, and no Switch shop', async () => {
    shops = () => Promise.resolve([{ organization_id: 'shop-b', name: LONG, current: true }]);
    render(
      <MemoryRouter>
        <AccountMenu onDark />
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByTestId('account-avatar'));
    expect(await screen.findByTestId('account-menu-shop')).toHaveTextContent(LONG);
    expect(screen.queryByTestId('switch-shop')).toBeNull();
  });

  it('W8: on a phone the header leaves the shop chip out; the name is in the menu', async () => {
    shops = () => Promise.resolve([{ organization_id: 'shop-b', name: LONG, current: true }]);
    render(
      <MemoryRouter>
        <AccountMenu onDark shopInHeader={false} />
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByTestId('account-avatar'));
    expect(screen.queryByTestId('current-shop')).toBeNull();
    expect(await screen.findByTestId('account-menu-shop')).toHaveTextContent(LONG);
  });
});

describe('Open the ticket (D7)', () => {
  it('opens the tab inside the tap, before the network wait, and loads the ticket into it', async () => {
    const order: string[] = [];
    const tab = { opener: {} as unknown, location: { href: '' }, close: vi.fn() };
    const win = { open: vi.fn(() => { order.push('open'); return tab; }), location: { href: '' } } as unknown as Window;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      order.push('fetch');
      return Promise.resolve(new Response('%PDF', { status: 200, headers: { 'content-type': 'application/pdf' } }));
    });
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:ticket');
    await openJobTicket('u-101', win);
    expect(order[0]).toBe('open');
    expect(tab.location.href).toBe('blob:ticket');
    expect(tab.opener).toBeNull();
    fetchSpy.mockRestore();
    create.mockRestore();
  });

  it('with no tab allowed, the ticket opens in this one', async () => {
    const win = { open: vi.fn(() => null), location: { href: '' } } as unknown as Window;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('%PDF', { status: 200, headers: { 'content-type': 'application/pdf' } }));
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:ticket');
    await openJobTicket('u-101', win);
    expect(win.location.href).toBe('blob:ticket');
    fetchSpy.mockRestore();
    create.mockRestore();
  });
});
