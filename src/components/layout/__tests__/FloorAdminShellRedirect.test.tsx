import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppLayout from '../AppLayout';
import { clearSession, setSession } from '../../../api/client';
import { resetCurrentUser } from '../../../lib/currentUser';

/** S2 (Clayton's word, 6 Dec 2026; Fable's read of fe #185): a Floor-only
 * user who types an admin address lands on the floor, from the admin shell as
 * from the production shell, instead of a refused page. Everyone else keeps
 * the admin page they asked for. */

vi.mock('../../../hooks/useMyOrganization', () => ({ useMyOrganization: () => ({ organization: { id: 'o', name: 'Shop', is_managed: true } }) }));
vi.mock('../../../hooks/useSelfServeOnboarding', () => ({ useSelfServeOnboarding: () => ({ selfServe: false }) }));
vi.mock('../../../hooks/useNotifications', () => ({ useNotifications: () => ({ unreadCount: 0, refresh: vi.fn(), notifications: [] }) }));
vi.mock('../../../hooks/useLoginLimiterStatus', () => ({ useLoginLimiterStatus: () => null }));
vi.mock('../../../api/auth', () => ({ getMe: vi.fn(() => Promise.resolve(null)), logout: vi.fn() }));

function tokenWith(roles: string[]): string {
  const b64 = (s: string) => btoa(s).replace(/=+$/, '');
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ sub: 'user-1', roles }))}.sig`;
}

/** Shows where the router actually is, so a redirect is visible. */
function Where() {
  return <div data-testid="page">{useLocation().pathname}</div>;
}

function adminShellAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/production/floor" element={<Where />} />
        <Route path="*" element={<AppLayout><Where /></AppLayout>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('the admin shell sends a Floor-only user to the floor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCurrentUser();
  });
  afterEach(() => clearSession());

  it.each(['/dashboard', '/settings/team', '/quotes'])('Floor typing %s lands on /production/floor', async (path) => {
    setSession({ access_token: tokenWith(['floor_worker']), token_type: 'bearer', expires_in: 900 });
    adminShellAt(path);
    await waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent('/production/floor'));
    expect(screen.queryByTestId('to-admin-link')).toBeNull();
  });

  it.each([['printer_admin'], ['order_desk'], ['floor_worker', 'order_desk']])('%s keeps the admin page it asked for', async (...roles) => {
    setSession({ access_token: tokenWith(roles), token_type: 'bearer', expires_in: 900 });
    adminShellAt('/dashboard');
    expect(await screen.findByTestId('page')).toHaveTextContent('/dashboard');
  });
});
