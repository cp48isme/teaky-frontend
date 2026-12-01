import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OperatorOnly, { shopHomePath } from '../../OperatorOnly';
import SettingsLayout from '../../../pages/settings/SettingsLayout';
import { clearSession, setSession } from '../../../api/client';
import { resetCurrentUser } from '../../../lib/currentUser';
import { PORTALS_ROOT } from '../../../lib/settingsPaths';

/** One shell, 4 of 5 (ruling 30 Nov 2026 night): the Teaky dashboard is the
 * operator's; a shop with a floor lands on Batches; a shop with portals and no
 * floor lands on its Settings home with Portals first. */

vi.mock('../../../api/auth', () => ({ getMe: vi.fn(), logout: vi.fn() }));
import { getMe } from '../../../api/auth';

function tokenWith(roles: string[], sub = 'user-1'): string {
  const b64 = (s: string) => btoa(s).replace(/=+$/, '');
  return `${b64('{"alg":"none"}')}.${b64(JSON.stringify({ sub, roles }))}.sig`;
}
const me = (roles: string[], has_floor: boolean) => ({ id: 'user-1', email: 'x@example.com', display_name: null, organization_id: 'o', roles, home: has_floor ? '/production/batches' : '/dashboard', has_floor });

function Routed() {
  return (
    <Routes>
      <Route path="/dashboard" element={<OperatorOnly><div data-testid="operator-dashboard">Teaky dashboard</div></OperatorOnly>} />
      <Route path="/analytics" element={<OperatorOnly><div data-testid="operator-analytics">analytics</div></OperatorOnly>} />
      <Route path="/production/batches" element={<div data-testid="batches">Batches</div>} />
      <Route path="/production/settings/portals" element={<div data-testid="portals">Portals</div>} />
    </Routes>
  );
}

describe('one shell: who lands where', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetCurrentUser();
  });
  afterEach(() => clearSession());

  it('the platform operator (super_admin) gets the Teaky dashboard', () => {
    setSession({ access_token: tokenWith(['super_admin']), token_type: 'bearer', expires_in: 900 });
    vi.mocked(getMe).mockResolvedValue(me(['super_admin'], true));
    render(<MemoryRouter initialEntries={['/dashboard']}><Routed /></MemoryRouter>);
    expect(screen.getByTestId('operator-dashboard')).toBeInTheDocument();
  });

  it("a shop with a floor: its admin reaching /dashboard lands on Batches", async () => {
    setSession({ access_token: tokenWith(['printer_admin']), token_type: 'bearer', expires_in: 900 });
    vi.mocked(getMe).mockResolvedValue(me(['printer_admin'], true));
    render(<MemoryRouter initialEntries={['/dashboard']}><Routed /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('batches')).toBeInTheDocument());
    expect(screen.queryByTestId('operator-dashboard')).toBeNull();
  });

  it('a shop with portals and no floor (RGI-shaped): /dashboard lands on the Settings home, Portals first', async () => {
    setSession({ access_token: tokenWith(['printer_admin']), token_type: 'bearer', expires_in: 900 });
    vi.mocked(getMe).mockResolvedValue(me(['printer_admin'], false));
    render(<MemoryRouter initialEntries={['/dashboard']}><Routed /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('portals')).toBeInTheDocument());
    expect(shopHomePath(me(['printer_admin'], false))).toBe(PORTALS_ROOT);
    expect(shopHomePath(me(['printer_admin'], true))).toBe('/production/batches');
    expect(shopHomePath(null)).toBe('/production/batches');
  });

  it("the operator's other surfaces send a shop role home too", async () => {
    setSession({ access_token: tokenWith(['sales_rep']), token_type: 'bearer', expires_in: 900 });
    vi.mocked(getMe).mockResolvedValue(me(['sales_rep'], false));
    render(<MemoryRouter initialEntries={['/analytics']}><Routed /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId('portals')).toBeInTheDocument());
    expect(screen.queryByTestId('operator-analytics')).toBeNull();
  });

  it('a shop without a floor leads its Settings tabs with Portals and Hotel orders', async () => {
    setSession({ access_token: tokenWith(['printer_admin']), token_type: 'bearer', expires_in: 900 });
    vi.mocked(getMe).mockResolvedValue(me(['printer_admin'], false));
    render(
      <MemoryRouter initialEntries={['/production/settings/portals']}>
        <Routes>
          <Route path="/production/settings" element={<SettingsLayout />}>
            <Route path="portals" element={<div />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(getMe).toHaveBeenCalled());
    await waitFor(() => {
      const labels = Array.from(screen.getByRole('navigation', { name: 'Settings' }).querySelectorAll('a')).map((a) => a.textContent?.trim());
      expect(labels.slice(0, 2)).toEqual(['Portals', 'Hotel orders']);
    });
  });
});
